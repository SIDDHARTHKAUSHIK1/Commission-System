import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { KycStatus } from '../../common/constants/commission.constants';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async getDirectReferrals(userId: string) {
    return this.prisma.user.findMany({
      where: { sponsorId: userId },
      select: {
        id: true,
        name: true,
        email: true,
        referralCode: true,
        isActive: true,
        kycStatus: true,
        kycDocumentType: true,
        kycDocumentNumber: true,
        kycNotes: true,
        kycSubmittedAt: true,
        createdAt: true,
        userPackages: {
          where: { status: 'ACTIVE' },
          select: { amount: true, package: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getSponsorTree(userId: string, maxDepth = 4) {
    const buildNode = async (id: string, depth: number): Promise<any> => {
      const user = await this.prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          email: true,
          referralCode: true,
          isActive: true,
          userPackages: {
            where: { status: 'ACTIVE' },
            select: { amount: true },
          },
          referrals: {
            select: { id: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      if (!user) return null;

      const activePackageTotal = user.userPackages.reduce(
        (sum, p) => sum + p.amount,
        0,
      );

      let children: any[] = [];
      if (depth < maxDepth) {
        children = (
          await Promise.all(
            user.referrals.map((r) => buildNode(r.id, depth + 1)),
          )
        ).filter(Boolean);
      }

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        referralCode: user.referralCode,
        isActive: user.isActive,
        activePackageTotal,
        directCount: user.referrals.length,
        children,
      };
    };

    return buildNode(userId, 0);
  }

  async getMyTeamByLevels(userId: string, maxLevels = 10) {
    const levels: {
      level: number;
      members: {
        id: string;
        name: string;
        referralCode: string;
        isActive: boolean;
        activeVolume: number;
      }[];
    }[] = [];

    let currentParentIds = [userId];
    const visited = new Set<string>([userId]);

    for (let level = 1; level <= maxLevels; level++) {
      if (currentParentIds.length === 0) break;

      const members = await this.prisma.user.findMany({
        where: { sponsorId: { in: currentParentIds } },
        select: {
          id: true,
          name: true,
          referralCode: true,
          isActive: true,
          businessVolumeEntries: { select: { amount: true } },
        },
        orderBy: { createdAt: 'asc' },
      });

      const filtered = members.filter((m) => !visited.has(m.id));
      if (filtered.length === 0) break;

      filtered.forEach((m) => visited.add(m.id));
      levels.push({
        level,
        members: filtered.map((m) => ({
          id: m.id,
          name: m.name,
          referralCode: m.referralCode,
          isActive: m.isActive,
          activeVolume: m.businessVolumeEntries.reduce(
            (s, b) => s + b.amount,
            0,
          ),
        })),
      });

      currentParentIds = filtered.map((m) => m.id);
    }

    return levels;
  }

  async getMyRanks(userId: string) {
    const [achieved, allRanks] = await Promise.all([
      this.prisma.userRank.findMany({
        where: { userId },
        include: { rank: true },
        orderBy: { achievedAt: 'desc' },
      }),
      this.prisma.rank.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    return { achieved, allRanks };
  }

  getAllUsers() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        referralCode: true,
        sponsorId: true,
        sponsor: { select: { id: true, name: true, referralCode: true } },
        isActive: true,
        kycStatus: true,
        kycDocumentType: true,
        kycDocumentNumber: true,
        kycNotes: true,
        kycSubmittedAt: true,
        createdAt: true,
        wallet: {
          select: {
            totalEarned: true,
            availableBalance: true,
            totalWithdrawn: true,
          },
        },
        userPackages: {
          where: { status: 'ACTIVE' },
          select: { amount: true, package: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async toggleUserActive(userId: string, isActive: boolean) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({
      where: { id: userId },
      data: { isActive },
      select: { id: true, name: true, email: true, isActive: true },
    });
  }

  async updateKycStatus(userId: string, kycStatus: KycStatus) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({
      where: { id: userId },
      data: { kycStatus },
      select: { id: true, name: true, email: true, kycStatus: true },
    });
  }

  async submitKyc(
    userId: string,
    documentType: string,
    documentNumber: string,
    notes: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        kycDocumentType: documentType.trim(),
        kycDocumentNumber: documentNumber.trim(),
        kycNotes: notes.trim(),
        kycSubmittedAt: new Date(),
        kycStatus: user.kycStatus === KycStatus.VERIFIED ? KycStatus.VERIFIED : KycStatus.PENDING,
      },
      select: {
        id: true,
        name: true,
        email: true,
        kycStatus: true,
        kycDocumentType: true,
        kycDocumentNumber: true,
        kycNotes: true,
        kycSubmittedAt: true,
      },
    });
  }
}

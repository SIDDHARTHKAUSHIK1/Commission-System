import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CommissionStatus,
  Role,
  UserPackageStatus,
  WithdrawalStatus,
} from '../../common/constants/commission.constants';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  async getFinancialReport() {
    const [
      totalUsers,
      activeUsers,
      activePackageAgg,
      pendingActivationsCount,
      commissionsByType,
      pendingWithdrawalsAgg,
      approvedWithdrawalsAgg,
      ranksAchievedCount,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: Role.USER } }),
      this.prisma.user.count({ where: { role: Role.USER, isActive: true } }),
      this.prisma.userPackage.aggregate({
        where: { status: UserPackageStatus.ACTIVE },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.userPackage.count({
        where: { status: UserPackageStatus.PENDING },
      }),
      this.prisma.commissionTransaction.groupBy({
        by: ['type'],
        where: { status: CommissionStatus.APPROVED },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.withdrawal.aggregate({
        where: { status: WithdrawalStatus.PENDING },
        _sum: { grossAmount: true },
        _count: { id: true },
      }),
      this.prisma.withdrawal.aggregate({
        where: { status: WithdrawalStatus.APPROVED },
        _sum: { grossAmount: true, adminFeeAmount: true, netAmount: true },
        _count: { id: true },
      }),
      this.prisma.userRank.count(),
    ]);

    const totalCommissionsPaid = commissionsByType.reduce(
      (s, c) => s + (c._sum.amount || 0),
      0,
    );

    return {
      totalUsers,
      activeUsers,
      totalBusinessVolume: activePackageAgg._sum.amount || 0,
      activePackageCount: activePackageAgg._count.id || 0,
      pendingActivationsCount,
      totalCommissionsPaid: Number(totalCommissionsPaid.toFixed(2)),
      commissionsByType: commissionsByType.map((c) => ({
        type: c.type,
        totalAmount: Number((c._sum.amount || 0).toFixed(2)),
        count: c._count.id,
      })),
      pendingWithdrawals: {
        count: pendingWithdrawalsAgg._count.id || 0,
        amount: Number((pendingWithdrawalsAgg._sum.grossAmount || 0).toFixed(2)),
      },
      approvedWithdrawals: {
        count: approvedWithdrawalsAgg._count.id || 0,
        grossAmount: Number(
          (approvedWithdrawalsAgg._sum.grossAmount || 0).toFixed(2),
        ),
        adminFeesCollected: Number(
          (approvedWithdrawalsAgg._sum.adminFeeAmount || 0).toFixed(2),
        ),
        netPaid: Number((approvedWithdrawalsAgg._sum.netAmount || 0).toFixed(2)),
      },
      ranksAchievedCount,
    };
  }

  getRanks() {
    return this.prisma.rank.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  createRank(data: {
    name: string;
    minTotalVolume: number;
    minSideRatio: number;
    rewardAmount: number;
    perkDescription?: string;
    badgeColor?: string;
    sortOrder?: number;
  }) {
    return this.prisma.rank.create({ data });
  }

  updateRank(
    id: string,
    data: {
      name?: string;
      minTotalVolume?: number;
      minSideRatio?: number;
      rewardAmount?: number;
      perkDescription?: string;
      isActive?: boolean;
    },
  ) {
    return this.prisma.rank.update({ where: { id }, data });
  }

  getRankAchievements() {
    return this.prisma.userRank.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, referralCode: true } },
        rank: true,
      },
      orderBy: { achievedAt: 'desc' },
    });
  }

  updateUserRankPerk(id: string, perkStatus: string) {
    return this.prisma.userRank.update({
      where: { id },
      data: { perkStatus },
      include: {
        user: { select: { id: true, name: true, email: true, referralCode: true } },
        rank: true,
      },
    });
  }
}

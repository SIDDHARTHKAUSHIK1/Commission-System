import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../database/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Role } from '../../common/constants/commission.constants';
import { PlacementService } from '../placement/placement.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private placementService: PlacementService,
  ) {}

  private generateReferralCode(name: string): string {
    const prefix = name
      .replace(/[^a-zA-Z]/g, '')
      .toUpperCase()
      .slice(0, 4)
      .padEnd(4, 'X');
    const suffix = Math.floor(1000 + Math.random() * 9000);
    return `DYN-${prefix}-${suffix}`;
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    let sponsorId: string | null = null;
    if (dto.sponsorCode && dto.sponsorCode.trim()) {
      const sponsor = await this.prisma.user.findUnique({
        where: { referralCode: dto.sponsorCode.trim().toUpperCase() },
      });
      if (!sponsor) {
        throw new BadRequestException(
          'Sponsor referral code not found. Please check and try again.',
        );
      }
      sponsorId = sponsor.id;
    } else {
      const rootAdmin = await this.prisma.user.findFirst({
        where: { role: Role.ADMIN },
        orderBy: { createdAt: 'asc' },
      });
      if (rootAdmin) {
        sponsorId = rootAdmin.id;
      }
    }

    let referralCode = this.generateReferralCode(dto.name);
    while (
      await this.prisma.user.findUnique({ where: { referralCode } })
    ) {
      referralCode = this.generateReferralCode(dto.name);
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email: dto.email.toLowerCase().trim(),
          passwordHash,
          role: Role.USER,
          referralCode,
          sponsorId,
          isActive: true,
          kycStatus: 'PENDING',
        },
      });

      await tx.wallet.create({
        data: {
          userId: created.id,
        },
      });

      await tx.placementNode.create({
        data: {
          userId: created.id,
        },
      });

      return created;
    });

    if (sponsorId) {
      try {
        await this.placementService.autoPlaceUser(user.id, sponsorId);
      } catch {
        // If auto-placement fails for any reason, user node remains unplaced for admin manual placement
      }
    }

    const token = this.signToken(user.id, user.email, user.role);
    return {
      accessToken: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        referralCode: user.referralCode,
        sponsorId: user.sponsorId,
        isActive: user.isActive,
        kycStatus: user.kycStatus,
      },
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const token = this.signToken(user.id, user.email, user.role);
    return {
      accessToken: token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        referralCode: user.referralCode,
        sponsorId: user.sponsorId,
        isActive: user.isActive,
        kycStatus: user.kycStatus,
      },
    };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        referralCode: true,
        sponsorId: true,
        sponsor: {
          select: { id: true, name: true, referralCode: true },
        },
        isActive: true,
        kycStatus: true,
        kycDocumentType: true,
        kycDocumentNumber: true,
        kycNotes: true,
        kycSubmittedAt: true,
        createdAt: true,
      },
    });
    return user;
  }

  private signToken(userId: string, email: string, role: string): string {
    return this.jwtService.sign({ sub: userId, email, role });
  }
}

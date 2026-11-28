import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { UserPackageStatus } from '../../common/constants/commission.constants';
import { CommissionDistributorService } from '../commission-engine/commission-distributor/commission-distributor.service';

@Injectable()
export class PackagesService {
  constructor(
    private prisma: PrismaService,
    private distributor: CommissionDistributorService,
  ) {}

  getActivePackages() {
    return this.prisma.package.findMany({
      where: { isActive: true },
      orderBy: { amount: 'asc' },
    });
  }

  getAllPackages() {
    return this.prisma.package.findMany({
      orderBy: { amount: 'asc' },
    });
  }

  createPackage(data: {
    name: string;
    amount: number;
    monthlyRoiPercent: number;
    description?: string;
  }) {
    return this.prisma.package.create({
      data: {
        name: data.name,
        amount: data.amount,
        monthlyRoiPercent: data.monthlyRoiPercent,
        description: data.description || '',
      },
    });
  }

  updatePackage(
    id: string,
    data: {
      name?: string;
      amount?: number;
      monthlyRoiPercent?: number;
      description?: string;
      isActive?: boolean;
    },
  ) {
    return this.prisma.package.update({
      where: { id },
      data,
    });
  }

  getMyPackages(userId: string) {
    return this.prisma.userPackage.findMany({
      where: { userId },
      include: { package: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  getAllActivations() {
    return this.prisma.userPackage.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, referralCode: true } },
        package: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async purchasePackage(
    userId: string,
    packageId: string,
    instantActivate = false,
    paymentMethod = 'USD',
    paymentReference = '',
  ) {
    const allowedMethods = ['USD', 'BTC', 'ETH', 'RNB'];
    const method = (paymentMethod || 'USD').toUpperCase();
    if (!allowedMethods.includes(method)) {
      throw new BadRequestException(
        `Unsupported payment method. Accepted: ${allowedMethods.join(', ')}`,
      );
    }

    const trimmedRef = (paymentReference || '').trim();
    if (!instantActivate && !trimmedRef) {
      throw new BadRequestException(
        'Transaction hash / payment reference is required for admin verification',
      );
    }

    const pkg = await this.prisma.package.findUnique({
      where: { id: packageId },
    });
    if (!pkg || !pkg.isActive) {
      throw new NotFoundException('Selected investment package is not available');
    }

    // 30-second duplicate-purchase guard
    const thirtySecondsAgo = new Date(Date.now() - 30_000);
    const recentDuplicate = await this.prisma.userPackage.findFirst({
      where: {
        userId,
        packageId: pkg.id,
        createdAt: { gte: thirtySecondsAgo },
      },
    });
    if (recentDuplicate) {
      throw new BadRequestException(
        'Duplicate purchase detected. Please wait 30 seconds before purchasing this package again.',
      );
    }

    const userPackage = await this.prisma.userPackage.create({
      data: {
        userId,
        packageId: pkg.id,
        amount: pkg.amount,
        monthlyRoiPercent: pkg.monthlyRoiPercent,
        paymentMethod: method,
        paymentReference: trimmedRef || 'DEMO-INSTANT',
        status: UserPackageStatus.PENDING,
      },
      include: { package: true },
    });

    if (instantActivate) {
      return this.approveActivation(userPackage.id, userId);
    }

    return userPackage;
  }

  async approveActivation(userPackageId: string, actorId: string) {
    const activated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.userPackage.findUnique({
        where: { id: userPackageId },
        include: { package: true },
      });

      if (!existing) {
        throw new NotFoundException('Package activation record not found');
      }
      if (existing.status === UserPackageStatus.ACTIVE) {
        throw new BadRequestException('Package is already active');
      }
      if (existing.status === UserPackageStatus.CANCELLED) {
        throw new BadRequestException('Cancelled package cannot be activated');
      }

      const updated = await tx.userPackage.update({
        where: { id: userPackageId },
        data: {
          status: UserPackageStatus.ACTIVE,
          activatedAt: new Date(),
        },
        include: { package: true },
      });

      await tx.businessVolumeLedger.create({
        data: {
          userId: updated.userId,
          userPackageId: updated.id,
          amount: updated.amount,
        },
      });

      return updated;
    });

    const commissions = await this.distributor.distributePackageCommissions(
      activated.userId,
      activated.id,
      activated.amount,
      actorId,
    );

    return {
      userPackage: activated,
      commissionsGenerated: commissions.length,
    };
  }
}

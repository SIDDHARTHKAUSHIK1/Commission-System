import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import {
  CommissionType,
  UserPackageStatus,
} from '../../../common/constants/commission.constants';
import { CommissionPayload } from '../direct-sponsor/direct-sponsor.service';
import { LevelRoiService } from '../level-roi/level-roi.service';

@Injectable()
export class TradingProfitService {
  constructor(
    private prisma: PrismaService,
    private levelRoiService: LevelRoiService,
  ) {}

  async calculateCyclePayloads(cycleName: string): Promise<{
    tradingPayloads: CommissionPayload[];
    levelRoiPayloads: CommissionPayload[];
    activePackageCount: number;
  }> {
    const activePackages = await this.prisma.userPackage.findMany({
      where: {
        status: UserPackageStatus.ACTIVE,
        user: { isActive: true },
      },
      include: {
        user: { select: { id: true, name: true } },
        package: { select: { name: true } },
      },
    });

    const tradingPayloads: CommissionPayload[] = [];
    const levelRoiPayloads: CommissionPayload[] = [];

    for (const userPkg of activePackages) {
      const roiAmount = Number(
        ((userPkg.amount * userPkg.monthlyRoiPercent) / 100).toFixed(2),
      );
      if (roiAmount <= 0) continue;

      tradingPayloads.push({
        beneficiaryId: userPkg.userId,
        sourceUserId: userPkg.userId,
        sourcePackageId: userPkg.id,
        type: CommissionType.TRADING_PROFIT,
        level: null,
        baseAmount: userPkg.amount,
        percentage: userPkg.monthlyRoiPercent,
        amount: roiAmount,
        note: `${cycleName}: ${userPkg.monthlyRoiPercent}% Trading Profit on ${userPkg.package.name} ($${userPkg.amount})`,
      });

      const uplineRoi = await this.levelRoiService.calculate(
        userPkg.userId,
        userPkg.id,
        roiAmount,
      );
      levelRoiPayloads.push(...uplineRoi);
    }

    return {
      tradingPayloads,
      levelRoiPayloads,
      activePackageCount: activePackages.length,
    };
  }
}

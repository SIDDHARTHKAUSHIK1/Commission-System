import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import {
  CommissionStatus,
  CommissionType,
  WalletTxType,
} from '../../../common/constants/commission.constants';
import {
  CommissionPayload,
  DirectSponsorService,
} from '../direct-sponsor/direct-sponsor.service';
import { GenerationBonusService } from '../generation-bonus/generation-bonus.service';
import { TradingProfitService } from '../trading-profit/trading-profit.service';
import { RewardsService } from '../rewards/rewards.service';

@Injectable()
export class CommissionDistributorService {
  constructor(
    private prisma: PrismaService,
    private directSponsorService: DirectSponsorService,
    private generationBonusService: GenerationBonusService,
    private tradingProfitService: TradingProfitService,
    private rewardsService: RewardsService,
  ) {}

  private walletIncrementData(type: CommissionType, amount: number) {
    const base = {
      totalEarned: { increment: amount },
      availableBalance: { increment: amount },
    };

    switch (type) {
      case CommissionType.TRADING_PROFIT:
        return { ...base, tradingProfitBalance: { increment: amount } };
      case CommissionType.DIRECT_SPONSOR:
        return { ...base, directSponsorBalance: { increment: amount } };
      case CommissionType.GENERATION_BONUS:
        return { ...base, generationBonusBalance: { increment: amount } };
      case CommissionType.LEVEL_ROI:
        return { ...base, levelRoiBalance: { increment: amount } };
      case CommissionType.REWARD:
        return { ...base, rewardsBalance: { increment: amount } };
      default:
        return base;
    }
  }

  private walletCreateData(
    userId: string,
    type: CommissionType,
    amount: number,
  ) {
    return {
      userId,
      tradingProfitBalance:
        type === CommissionType.TRADING_PROFIT ? amount : 0,
      directSponsorBalance:
        type === CommissionType.DIRECT_SPONSOR ? amount : 0,
      generationBonusBalance:
        type === CommissionType.GENERATION_BONUS ? amount : 0,
      levelRoiBalance: type === CommissionType.LEVEL_ROI ? amount : 0,
      rewardsBalance: type === CommissionType.REWARD ? amount : 0,
      totalEarned: amount,
      availableBalance: amount,
    };
  }

  async creditCommissionInTx(
    tx: Prisma.TransactionClient,
    payload: CommissionPayload,
  ) {
    const commissionTx = await tx.commissionTransaction.create({
      data: {
        beneficiaryId: payload.beneficiaryId,
        sourceUserId: payload.sourceUserId,
        sourcePackageId: payload.sourcePackageId ?? null,
        type: payload.type,
        level: payload.level,
        baseAmount: payload.baseAmount,
        percentage: payload.percentage,
        amount: payload.amount,
        status: CommissionStatus.APPROVED,
        note: payload.note,
      },
    });

    const wallet = await tx.wallet.upsert({
      where: { userId: payload.beneficiaryId },
      update: this.walletIncrementData(payload.type, payload.amount),
      create: this.walletCreateData(
        payload.beneficiaryId,
        payload.type,
        payload.amount,
      ),
    });

    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        userId: payload.beneficiaryId,
        type: WalletTxType.CREDIT,
        category: payload.type,
        amount: payload.amount,
        balanceAfter: Number(wallet.availableBalance.toFixed(2)),
        referenceId: commissionTx.id,
        description: payload.note,
      },
    });

    return commissionTx;
  }

  async distributePackageCommissions(
    sourceUserId: string,
    sourcePackageId: string,
    qualifyingAmount: number,
    actorId?: string,
  ) {
    const direct = await this.directSponsorService.calculate(
      sourceUserId,
      sourcePackageId,
      qualifyingAmount,
    );
    const generation = await this.generationBonusService.calculate(
      sourceUserId,
      sourcePackageId,
      qualifyingAmount,
    );

    const allPayloads: CommissionPayload[] = [
      ...(direct ? [direct] : []),
      ...generation,
    ];

    const created = await this.prisma.$transaction(async (tx) => {
      const records: any[] = [];
      for (const payload of allPayloads) {
        records.push(await this.creditCommissionInTx(tx, payload));
      }

      await tx.commissionLog.create({
        data: {
          action: 'PACKAGE_COMMISSION_DISTRIBUTED',
          details: `Distributed ${records.length} commissions totaling $${records
            .reduce((s, r) => s + r.amount, 0)
            .toFixed(2)} for package ${sourcePackageId} ($${qualifyingAmount})`,
          actorId: actorId ?? sourceUserId,
        },
      });

      return records;
    });

    await this.evaluateAndDistributeRankRewards(actorId ?? sourceUserId);

    return created;
  }

  async distributeTradingProfitCycle(
    actorId: string,
    cycleName: string,
    notes = '',
  ) {
    const { tradingPayloads, levelRoiPayloads, activePackageCount } =
      await this.tradingProfitService.calculateCyclePayloads(cycleName);

    const allPayloads = [...tradingPayloads, ...levelRoiPayloads];
    const totalAmount = Number(
      allPayloads.reduce((sum, p) => sum + p.amount, 0).toFixed(2),
    );

    return this.prisma.$transaction(async (tx) => {
      for (const payload of allPayloads) {
        await this.creditCommissionInTx(tx, payload);
      }

      const tradingRecord = await tx.tradingRecord.create({
        data: {
          cycleName,
          notes,
          distributedCount: allPayloads.length,
          totalDistributedAmount: totalAmount,
          createdById: actorId,
        },
      });

      await tx.commissionLog.create({
        data: {
          action: 'TRADING_PROFIT_CYCLE_DISTRIBUTED',
          details: `Cycle "${cycleName}": ${activePackageCount} active packages, ${tradingPayloads.length} trading profit payouts, ${levelRoiPayloads.length} level ROI payouts. Total: $${totalAmount}`,
          actorId,
        },
      });

      return {
        tradingRecord,
        tradingProfitCount: tradingPayloads.length,
        levelRoiCount: levelRoiPayloads.length,
        totalDistributedAmount: totalAmount,
      };
    });
  }

  async evaluateAndDistributeRankRewards(actorId?: string) {
    const { payloads, achievedRecords } =
      await this.rewardsService.evaluateEligibleRewards();

    if (achievedRecords.length === 0) {
      return { achievedCount: 0, totalRewardAmount: 0, achievedRecords: [] };
    }

    return this.prisma.$transaction(async (tx) => {
      for (const rec of achievedRecords) {
        await tx.userRank.create({
          data: {
            userId: rec.userId,
            rankId: rec.rankId,
            leftVolume: rec.leftVolume,
            rightVolume: rec.rightVolume,
            totalVolume: rec.totalVolume,
            rewardPaid: rec.rewardAmount,
            perkStatus: rec.perkDescription ? 'PENDING' : 'NONE',
          },
        });
      }

      for (const payload of payloads) {
        await this.creditCommissionInTx(tx, payload);
      }

      const totalRewardAmount = Number(
        payloads.reduce((s, p) => s + p.amount, 0).toFixed(2),
      );

      await tx.commissionLog.create({
        data: {
          action: 'RANK_REWARDS_DISTRIBUTED',
          details: `Awarded ${achievedRecords.length} rank achievements totaling $${totalRewardAmount}`,
          actorId: actorId ?? null,
        },
      });

      return {
        achievedCount: achievedRecords.length,
        totalRewardAmount,
        achievedRecords,
      };
    });
  }

  async approveCommission(commissionId: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const commission = await tx.commissionTransaction.findUnique({
        where: { id: commissionId },
      });
      if (!commission) {
        throw new NotFoundException('Commission transaction not found');
      }
      if (commission.status !== CommissionStatus.PENDING) {
        throw new BadRequestException(
          `Commission is already ${commission.status}`,
        );
      }

      const updated = await tx.commissionTransaction.update({
        where: { id: commissionId },
        data: { status: CommissionStatus.APPROVED },
      });

      const wallet = await tx.wallet.upsert({
        where: { userId: commission.beneficiaryId },
        update: this.walletIncrementData(
          commission.type as CommissionType,
          commission.amount,
        ),
        create: this.walletCreateData(
          commission.beneficiaryId,
          commission.type as CommissionType,
          commission.amount,
        ),
      });

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          userId: commission.beneficiaryId,
          type: WalletTxType.CREDIT,
          category: commission.type,
          amount: commission.amount,
          balanceAfter: Number(wallet.availableBalance.toFixed(2)),
          referenceId: commission.id,
          description: `Approved: ${commission.note}`,
        },
      });

      await tx.commissionLog.create({
        data: {
          action: 'COMMISSION_APPROVED',
          details: `Approved commission ${commission.id} ($${commission.amount})`,
          actorId,
        },
      });

      return updated;
    });
  }

  async reverseCommission(
    commissionId: string,
    actorId: string,
    reason = 'Reversed by administrator',
  ) {
    return this.prisma.$transaction(async (tx) => {
      const commission = await tx.commissionTransaction.findUnique({
        where: { id: commissionId },
      });
      if (!commission) {
        throw new NotFoundException('Commission transaction not found');
      }
      if (commission.status === CommissionStatus.REVERSED) {
        throw new BadRequestException('Commission has already been reversed');
      }

      await tx.commissionTransaction.update({
        where: { id: commissionId },
        data: { status: CommissionStatus.REVERSED },
      });

      const reversalTx = await tx.commissionTransaction.create({
        data: {
          beneficiaryId: commission.beneficiaryId,
          sourceUserId: commission.sourceUserId,
          sourcePackageId: commission.sourcePackageId,
          type: commission.type,
          level: commission.level,
          baseAmount: commission.baseAmount,
          percentage: commission.percentage,
          amount: -commission.amount,
          status: CommissionStatus.REVERSED,
          reversedFromId: commission.id,
          note: `REVERSAL: ${reason} (Original: ${commission.id})`,
        },
      });

      if (commission.status === CommissionStatus.APPROVED) {
        const wallet = await tx.wallet.update({
          where: { userId: commission.beneficiaryId },
          data: this.walletIncrementData(
            commission.type as CommissionType,
            -commission.amount,
          ),
        });

        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            userId: commission.beneficiaryId,
            type: WalletTxType.REVERSAL,
            category: commission.type,
            amount: -commission.amount,
            balanceAfter: Number(wallet.availableBalance.toFixed(2)),
            referenceId: reversalTx.id,
            description: `Reversal: ${reason}`,
          },
        });
      }

      await tx.commissionLog.create({
        data: {
          action: 'COMMISSION_REVERSED',
          details: `Reversed commission ${commission.id} (-$${commission.amount}). Reason: ${reason}`,
          actorId,
        },
      });

      return reversalTx;
    });
  }
}

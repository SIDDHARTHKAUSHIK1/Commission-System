import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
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
import { LevelRoiService } from '../level-roi/level-roi.service';
import { TradingProfitService } from '../trading-profit/trading-profit.service';
import { RewardsService } from '../rewards/rewards.service';

@Injectable()
export class CommissionDistributorService implements OnModuleInit {
  private schedulerTimer: NodeJS.Timeout | null = null;

  constructor(
    private prisma: PrismaService,
    private directSponsorService: DirectSponsorService,
    private generationBonusService: GenerationBonusService,
    private levelRoiService: LevelRoiService,
    private tradingProfitService: TradingProfitService,
    private rewardsService: RewardsService,
  ) {}

  onModuleInit() {
    // Periodic check every 6 hours so daily ROI accrual & 1st-of-month payout run reliably
    this.schedulerTimer = setInterval(() => {
      this.runScheduledMaintenance().catch(() => {});
    }, 6 * 60 * 60 * 1000);
  }

  private async runScheduledMaintenance() {
    await this.accrueDailyRoi(undefined, undefined, true);
    const now = new Date();
    if (now.getUTCDate() === 1) {
      await this.creditMonthlyRoiToWallets();
    }
  }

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
    let finalAmount = payload.amount;
    let finalNote = payload.note;

    const [activePkgAgg, existingWallet, passiveCapRule, workingCapRule] =
      await Promise.all([
        tx.userPackage.aggregate({
          where: { userId: payload.beneficiaryId, status: 'ACTIVE' },
          _sum: { amount: true },
        }),
        tx.wallet.findUnique({ where: { userId: payload.beneficiaryId } }),
        tx.commissionRule.findUnique({ where: { key: 'PASSIVE_CAP_MULTIPLIER' } }),
        tx.commissionRule.findUnique({ where: { key: 'WORKING_CAP_MULTIPLIER' } }),
      ]);

    const activeInvested = activePkgAgg._sum.amount || 0;
    if (activeInvested > 0) {
      const passiveMult = passiveCapRule ? passiveCapRule.percentage : 2;
      const workingMult = workingCapRule ? workingCapRule.percentage : 4;
      const currentTotalEarned = existingWallet?.totalEarned || 0;
      const currentPassiveEarned = existingWallet?.tradingProfitBalance || 0;

      const remainingTotalRoom = Math.max(
        0,
        activeInvested * workingMult - currentTotalEarned,
      );
      finalAmount = Math.min(finalAmount, remainingTotalRoom);

      if (payload.type === CommissionType.TRADING_PROFIT) {
        const remainingPassiveRoom = Math.max(
          0,
          activeInvested * passiveMult - currentPassiveEarned,
        );
        finalAmount = Math.min(finalAmount, remainingPassiveRoom);
      }

      if (
        payload.type === CommissionType.GENERATION_BONUS ||
        payload.type === CommissionType.LEVEL_ROI
      ) {
        const startOfUtcDay = new Date();
        startOfUtcDay.setUTCHours(0, 0, 0, 0);
        const todayTeamAgg = await tx.commissionTransaction.aggregate({
          where: {
            beneficiaryId: payload.beneficiaryId,
            status: CommissionStatus.APPROVED,
            type: { in: [CommissionType.GENERATION_BONUS, CommissionType.LEVEL_ROI] },
            createdAt: { gte: startOfUtcDay },
          },
          _sum: { amount: true },
        });
        const earnedTodayTeam = todayTeamAgg._sum.amount || 0;
        const dailyRoomRemaining = Math.max(0, activeInvested - earnedTodayTeam);
        finalAmount = Math.min(finalAmount, dailyRoomRemaining);
      }

      finalAmount = Number(Math.max(0, finalAmount).toFixed(2));
      if (finalAmount < payload.amount) {
        finalNote = `${payload.note} [INCOME_CAPPED: $${payload.amount} -> $${finalAmount}]`;
        await tx.commissionLog.create({
          data: {
            action: 'INCOME_CAPPED',
            details: `Capped ${payload.type} for user ${payload.beneficiaryId} from $${payload.amount} to $${finalAmount} (activeInvested=$${activeInvested})`,
            actorId: payload.beneficiaryId,
          },
        });
      }
      if (finalAmount <= 0) {
        return null;
      }
    }

    const commissionTx = await tx.commissionTransaction.create({
      data: {
        beneficiaryId: payload.beneficiaryId,
        sourceUserId: payload.sourceUserId,
        sourcePackageId: payload.sourcePackageId ?? null,
        type: payload.type,
        level: payload.level,
        baseAmount: payload.baseAmount,
        percentage: payload.percentage,
        amount: finalAmount,
        status: CommissionStatus.APPROVED,
        note: finalNote,
      },
    });

    const wallet = await tx.wallet.upsert({
      where: { userId: payload.beneficiaryId },
      update: this.walletIncrementData(payload.type, finalAmount),
      create: this.walletCreateData(
        payload.beneficiaryId,
        payload.type,
        finalAmount,
      ),
    });

    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        userId: payload.beneficiaryId,
        type: WalletTxType.CREDIT,
        category: payload.type,
        amount: finalAmount,
        balanceAfter: Number(wallet.availableBalance.toFixed(2)),
        referenceId: commissionTx.id,
        description: finalNote,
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
        const res = await this.creditCommissionInTx(tx, payload);
        if (res) records.push(res);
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

  async accrueDailyRoi(
    actorId?: string,
    accrualDate?: string,
    silentIfAlreadyRun = false,
  ) {
    const dateKey = accrualDate || new Date().toISOString().slice(0, 10);

    const activePackages = await this.prisma.userPackage.findMany({
      where: { status: 'ACTIVE', user: { isActive: true } },
      include: {
        user: { select: { id: true, name: true } },
        package: { select: { name: true } },
      },
    });

    const existingAccruals = await this.prisma.roiAccrual.findMany({
      where: { accrualDate: dateKey },
      select: { userPackageId: true },
    });
    const alreadyAccruedPkgIds = new Set(
      existingAccruals.map((a) => a.userPackageId),
    );

    const pendingPackages = activePackages.filter(
      (p) => !alreadyAccruedPkgIds.has(p.id),
    );
    if (pendingPackages.length === 0) {
      if (silentIfAlreadyRun) {
        return { accrualDate: dateKey, accruedCount: 0, totalAccrued: 0 };
      }
      return {
        accrualDate: dateKey,
        accruedCount: 0,
        totalAccrued: 0,
        message: `Daily ROI already accrued for ${dateKey}`,
      };
    }

    const levelRoiPayloads: CommissionPayload[] = [];
    const accrualsToCreate: {
      userId: string;
      userPackageId: string;
      amount: number;
      dailyRatePercent: number;
      accrualDate: string;
    }[] = [];

    for (const userPkg of pendingPackages) {
      const dailyRate = Number((userPkg.monthlyRoiPercent / 30).toFixed(4));
      const roiAmount = Number(((userPkg.amount * dailyRate) / 100).toFixed(2));
      if (roiAmount <= 0) continue;

      accrualsToCreate.push({
        userId: userPkg.userId,
        userPackageId: userPkg.id,
        amount: roiAmount,
        dailyRatePercent: dailyRate,
        accrualDate: dateKey,
      });

      const uplineRoi = await this.levelRoiService.calculate(
        userPkg.userId,
        userPkg.id,
        roiAmount,
      );
      levelRoiPayloads.push(...uplineRoi);
    }

    return this.prisma.$transaction(async (tx) => {
      for (const acc of accrualsToCreate) {
        await tx.roiAccrual.create({
          data: {
            ...acc,
            status: 'PENDING',
          },
        });
      }

      let levelRoiCreditedCount = 0;
      for (const payload of levelRoiPayloads) {
        const res = await this.creditCommissionInTx(tx, payload);
        if (res) levelRoiCreditedCount++;
      }

      const totalAccrued = Number(
        accrualsToCreate.reduce((s, a) => s + a.amount, 0).toFixed(2),
      );

      await tx.commissionLog.create({
        data: {
          action: 'DAILY_ROI_ACCRUED',
          details: `Daily ROI accrued for ${dateKey}: ${accrualsToCreate.length} packages ($${totalAccrued} pending monthly credit), ${levelRoiCreditedCount} ROI-Generation payouts`,
          actorId: actorId ?? null,
        },
      });

      return {
        accrualDate: dateKey,
        accruedCount: accrualsToCreate.length,
        totalAccrued,
        levelRoiCreditedCount,
      };
    });
  }

  async creditMonthlyRoiToWallets(actorId?: string) {
    const pendingAccruals = await this.prisma.roiAccrual.findMany({
      where: { status: 'PENDING' },
      orderBy: { accrualDate: 'asc' },
    });

    if (pendingAccruals.length === 0) {
      return {
        creditedUsers: 0,
        accrualsCleared: 0,
        totalCredited: 0,
        message: 'No pending ROI accruals to credit',
      };
    }

    const byUser = new Map<string, { total: number; ids: string[] }>();
    for (const acc of pendingAccruals) {
      const entry = byUser.get(acc.userId) || { total: 0, ids: [] };
      entry.total = Number((entry.total + acc.amount).toFixed(2));
      entry.ids.push(acc.id);
      byUser.set(acc.userId, entry);
    }

    return this.prisma.$transaction(async (tx) => {
      let creditedUsers = 0;
      let totalCredited = 0;

      for (const [userId, data] of byUser.entries()) {
        if (data.total <= 0) continue;
        const res = await this.creditCommissionInTx(tx, {
          beneficiaryId: userId,
          sourceUserId: userId,
          type: CommissionType.TRADING_PROFIT,
          level: null,
          baseAmount: data.total,
          percentage: 100,
          amount: data.total,
          note: `Monthly ROI Payout (${data.ids.length} daily accrual(s) credited to wallet)`,
        });
        if (res) {
          creditedUsers++;
          totalCredited = Number((totalCredited + res.amount).toFixed(2));
        }
      }

      await tx.roiAccrual.updateMany({
        where: { id: { in: pendingAccruals.map((a) => a.id) } },
        data: { status: 'CREDITED', creditedAt: new Date() },
      });

      const cycleLabel = `Monthly ROI Payout (${new Date().toISOString().slice(0, 7)})`;
      await tx.tradingRecord.create({
        data: {
          cycleName: cycleLabel,
          notes: `Credited ${pendingAccruals.length} daily accruals across ${creditedUsers} members`,
          distributedCount: creditedUsers,
          totalDistributedAmount: totalCredited,
          createdById: actorId ?? 'SYSTEM',
        },
      });

      await tx.commissionLog.create({
        data: {
          action: 'MONTHLY_ROI_CREDITED',
          details: `${cycleLabel}: credited $${totalCredited} across ${creditedUsers} members (${pendingAccruals.length} accruals)`,
          actorId: actorId ?? null,
        },
      });

      return {
        creditedUsers,
        accrualsCleared: pendingAccruals.length,
        totalCredited,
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

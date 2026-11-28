import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  KycStatus,
  WalletTxType,
  WithdrawalStatus,
} from '../../common/constants/commission.constants';

@Injectable()
export class WalletService {
  constructor(private prisma: PrismaService) {}

  async getWithdrawalConfig() {
    const [minRule, feeRule, dayRule, enforceRule] = await Promise.all([
      this.prisma.commissionRule.findUnique({
        where: { key: 'MIN_WITHDRAWAL' },
      }),
      this.prisma.commissionRule.findUnique({
        where: { key: 'WITHDRAWAL_FEE_PERCENT' },
      }),
      this.prisma.commissionRule.findUnique({
        where: { key: 'WITHDRAWAL_DAY' },
      }),
      this.prisma.commissionRule.findUnique({
        where: { key: 'ENFORCE_WITHDRAWAL_SCHEDULE' },
      }),
    ]);

    return {
      minWithdrawal: minRule ? minRule.percentage : 10,
      adminFeePercent: feeRule ? feeRule.percentage : 5,
      withdrawalDay: dayRule ? Math.round(dayRule.percentage) : 7,
      enforceWithdrawalSchedule: enforceRule ? enforceRule.percentage >= 1 : true,
    };
  }

  async getMyWallet(userId: string) {
    const wallet = await this.prisma.wallet.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    const startOfUtcDay = new Date();
    startOfUtcDay.setUTCHours(0, 0, 0, 0);

    const [
      transactions,
      withdrawals,
      config,
      pendingAccrualAgg,
      recentRoiAccruals,
      activePkgAgg,
      todayTeamAgg,
      passiveCapRule,
      workingCapRule,
    ] = await Promise.all([
      this.prisma.walletTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.withdrawal.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      this.getWithdrawalConfig(),
      this.prisma.roiAccrual.aggregate({
        where: { userId, status: 'PENDING' },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.roiAccrual.findMany({
        where: { userId },
        include: { userPackage: { include: { package: { select: { name: true } } } } },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.userPackage.aggregate({
        where: { userId, status: 'ACTIVE' },
        _sum: { amount: true },
      }),
      this.prisma.commissionTransaction.aggregate({
        where: {
          beneficiaryId: userId,
          status: 'APPROVED',
          type: { in: ['GENERATION_BONUS', 'LEVEL_ROI'] },
          createdAt: { gte: startOfUtcDay },
        },
        _sum: { amount: true },
      }),
      this.prisma.commissionRule.findUnique({ where: { key: 'PASSIVE_CAP_MULTIPLIER' } }),
      this.prisma.commissionRule.findUnique({ where: { key: 'WORKING_CAP_MULTIPLIER' } }),
    ]);

    const activeInvested = activePkgAgg._sum.amount || 0;
    const passiveMult = passiveCapRule ? passiveCapRule.percentage : 2;
    const workingMult = workingCapRule ? workingCapRule.percentage : 4;

    return {
      wallet,
      transactions,
      withdrawals,
      config,
      pendingRoiAccrualTotal: Number((pendingAccrualAgg._sum.amount || 0).toFixed(2)),
      pendingRoiAccrualCount: pendingAccrualAgg._count.id || 0,
      recentRoiAccruals,
      capSummary: {
        activeInvested,
        passiveEarned: wallet.tradingProfitBalance,
        passiveCap: Number((activeInvested * passiveMult).toFixed(2)),
        totalEarned: wallet.totalEarned,
        workingCap: Number((activeInvested * workingMult).toFixed(2)),
        dailyTeamEarned: Number((todayTeamAgg._sum.amount || 0).toFixed(2)),
        dailyTeamCap: activeInvested,
      },
    };
  }

  async requestWithdrawal(
    userId: string,
    grossAmount: number,
    payoutMethod: string,
    payoutDetails: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true, kycStatus: true },
    });

    if (!user) throw new NotFoundException('User not found');
    if (user.kycStatus !== KycStatus.VERIFIED) {
      throw new BadRequestException(
        'KYC verification is required before requesting a withdrawal',
      );
    }

    const {
      minWithdrawal,
      adminFeePercent,
      withdrawalDay,
      enforceWithdrawalSchedule,
    } = await this.getWithdrawalConfig();

    const allowedMethods = ['USD', 'BTC', 'ETH', 'RNB'];
    const method = (payoutMethod || '').toUpperCase();
    if (!allowedMethods.includes(method)) {
      throw new BadRequestException(
        `Invalid payout method. Accepted methods: ${allowedMethods.join(', ')}`,
      );
    }

    const currentDay = new Date().getUTCDate();
    if (enforceWithdrawalSchedule && currentDay !== withdrawalDay) {
      throw new BadRequestException(
        `Withdrawals are only processed on day ${withdrawalDay} of each month (today is day ${currentDay}). Admin can override this in Rules for testing.`,
      );
    }

    if (grossAmount < minWithdrawal) {
      throw new BadRequestException(
        `Minimum withdrawal amount is $${minWithdrawal}`,
      );
    }

    const adminFeeAmount = Number(
      ((grossAmount * adminFeePercent) / 100).toFixed(2),
    );
    const netAmount = Number((grossAmount - adminFeeAmount).toFixed(2));

    return this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { userId } });
      if (!wallet || wallet.availableBalance < grossAmount) {
        throw new BadRequestException(
          `Insufficient available balance. Available: $${wallet?.availableBalance.toFixed(2) ?? '0.00'}`,
        );
      }

      const updatedWallet = await tx.wallet.update({
        where: { userId },
        data: {
          availableBalance: { decrement: grossAmount },
        },
      });

      const withdrawal = await tx.withdrawal.create({
        data: {
          userId,
          grossAmount,
          adminFeePercent,
          adminFeeAmount,
          netAmount,
          payoutMethod,
          payoutDetails,
          status: WithdrawalStatus.PENDING,
        },
      });

      await tx.walletTransaction.create({
        data: {
          walletId: updatedWallet.id,
          userId,
          type: WalletTxType.DEBIT,
          category: 'WITHDRAWAL',
          amount: -grossAmount,
          balanceAfter: Number(updatedWallet.availableBalance.toFixed(2)),
          referenceId: withdrawal.id,
          description: `Withdrawal request #${withdrawal.id.slice(0, 8)} ($${grossAmount} gross, $${adminFeeAmount} fee, $${netAmount} net)`,
        },
      });

      return withdrawal;
    });
  }

  getAllWithdrawals(status?: string) {
    return this.prisma.withdrawal.findMany({
      where: status ? { status } : undefined,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            referralCode: true,
            kycStatus: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async processWithdrawal(
    withdrawalId: string,
    action: 'APPROVE' | 'REJECT',
    adminNote: string,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const withdrawal = await tx.withdrawal.findUnique({
        where: { id: withdrawalId },
      });

      if (!withdrawal) {
        throw new NotFoundException('Withdrawal request not found');
      }
      if (withdrawal.status !== WithdrawalStatus.PENDING) {
        throw new BadRequestException(
          `Withdrawal has already been ${withdrawal.status.toLowerCase()}`,
        );
      }

      const nextStatus =
        action === 'APPROVE'
          ? WithdrawalStatus.APPROVED
          : WithdrawalStatus.REJECTED;

      const updated = await tx.withdrawal.update({
        where: { id: withdrawalId },
        data: {
          status: nextStatus,
          adminNote: adminNote || '',
          processedAt: new Date(),
        },
      });

      if (action === 'APPROVE') {
        await tx.wallet.update({
          where: { userId: withdrawal.userId },
          data: {
            totalWithdrawn: { increment: withdrawal.grossAmount },
          },
        });
      } else {
        const refundedWallet = await tx.wallet.update({
          where: { userId: withdrawal.userId },
          data: {
            availableBalance: { increment: withdrawal.grossAmount },
          },
        });

        await tx.walletTransaction.create({
          data: {
            walletId: refundedWallet.id,
            userId: withdrawal.userId,
            type: WalletTxType.REFUND,
            category: 'WITHDRAWAL_REFUND',
            amount: withdrawal.grossAmount,
            balanceAfter: Number(refundedWallet.availableBalance.toFixed(2)),
            referenceId: withdrawal.id,
            description: `Withdrawal rejected & refunded: ${adminNote || 'Rejected by admin'}`,
          },
        });
      }

      await tx.commissionLog.create({
        data: {
          action: `WITHDRAWAL_${nextStatus}`,
          details: `Withdrawal ${withdrawal.id} ($${withdrawal.grossAmount}) ${nextStatus.toLowerCase()} by admin`,
          actorId,
        },
      });

      return updated;
    });
  }

  getAllWalletTransactions() {
    return this.prisma.walletTransaction.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, referralCode: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
}

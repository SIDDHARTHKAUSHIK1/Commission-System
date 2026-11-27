import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { CommissionType } from '../../../common/constants/commission.constants';

export interface CommissionPayload {
  beneficiaryId: string;
  sourceUserId: string;
  sourcePackageId?: string;
  type: CommissionType;
  level: number | null;
  baseAmount: number;
  percentage: number;
  amount: number;
  note: string;
}

@Injectable()
export class DirectSponsorService {
  constructor(private prisma: PrismaService) {}

  async calculate(
    sourceUserId: string,
    sourcePackageId: string,
    qualifyingAmount: number,
  ): Promise<CommissionPayload | null> {
    const sourceUser = await this.prisma.user.findUnique({
      where: { id: sourceUserId },
      select: { id: true, name: true, sponsorId: true },
    });

    if (!sourceUser?.sponsorId) {
      return null;
    }

    const sponsor = await this.prisma.user.findUnique({
      where: { id: sourceUser.sponsorId },
      select: { id: true, name: true, isActive: true },
    });

    if (!sponsor || !sponsor.isActive) {
      return null;
    }

    const rule = await this.prisma.commissionRule.findUnique({
      where: { key: 'DIRECT_SPONSOR_0' },
    });

    if (!rule || !rule.isActive || rule.percentage <= 0) {
      return null;
    }

    const amount = Number(
      ((qualifyingAmount * rule.percentage) / 100).toFixed(2),
    );
    if (amount <= 0) return null;

    return {
      beneficiaryId: sponsor.id,
      sourceUserId,
      sourcePackageId,
      type: CommissionType.DIRECT_SPONSOR,
      level: 1,
      baseAmount: qualifyingAmount,
      percentage: rule.percentage,
      amount,
      note: `Direct Sponsor (${rule.percentage}%) from ${sourceUser.name}'s $${qualifyingAmount} package`,
    };
  }
}

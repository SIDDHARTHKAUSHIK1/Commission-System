import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { CommissionType } from '../../../common/constants/commission.constants';
import { CommissionPayload } from '../direct-sponsor/direct-sponsor.service';

@Injectable()
export class GenerationBonusService {
  constructor(private prisma: PrismaService) {}

  async calculate(
    sourceUserId: string,
    sourcePackageId: string,
    qualifyingAmount: number,
  ): Promise<CommissionPayload[]> {
    const rules = await this.prisma.commissionRule.findMany({
      where: { type: CommissionType.GENERATION_BONUS, isActive: true },
      orderBy: { level: 'asc' },
    });

    if (rules.length === 0) return [];

    const ruleByLevel = new Map(rules.map((r) => [r.level, r]));
    const sourceUser = await this.prisma.user.findUnique({
      where: { id: sourceUserId },
      select: { id: true, name: true, sponsorId: true },
    });
    if (!sourceUser) return [];

    const payloads: CommissionPayload[] = [];
    const visited = new Set<string>([sourceUserId]);
    let currentSponsorId = sourceUser.sponsorId;

    for (let level = 1; level <= 10; level++) {
      if (!currentSponsorId || visited.has(currentSponsorId)) break;
      visited.add(currentSponsorId);

      const upline = await this.prisma.user.findUnique({
        where: { id: currentSponsorId },
        select: { id: true, name: true, sponsorId: true, isActive: true },
      });
      if (!upline) break;

      const rule = ruleByLevel.get(level);
      if (upline.isActive && rule && rule.percentage > 0) {
        const amount = Number(
          ((qualifyingAmount * rule.percentage) / 100).toFixed(2),
        );
        if (amount > 0) {
          payloads.push({
            beneficiaryId: upline.id,
            sourceUserId,
            sourcePackageId,
            type: CommissionType.GENERATION_BONUS,
            level,
            baseAmount: qualifyingAmount,
            percentage: rule.percentage,
            amount,
            note: `Generation Bonus Level ${level} (${rule.percentage}%) from ${sourceUser.name}'s $${qualifyingAmount} package`,
          });
        }
      }

      currentSponsorId = upline.sponsorId;
    }

    return payloads;
  }
}

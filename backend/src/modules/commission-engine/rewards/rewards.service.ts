import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { PlacementService } from '../../placement/placement.service';
import { CommissionType, Role } from '../../../common/constants/commission.constants';
import { CommissionPayload } from '../direct-sponsor/direct-sponsor.service';

export interface RankRewardEvaluation {
  payloads: CommissionPayload[];
  achievedRecords: {
    userId: string;
    rankId: string;
    rankName: string;
    leftVolume: number;
    rightVolume: number;
    totalVolume: number;
    rewardAmount: number;
    perkDescription: string;
  }[];
}

@Injectable()
export class RewardsService {
  constructor(
    private prisma: PrismaService,
    private placementService: PlacementService,
  ) {}

  async evaluateEligibleRewards(): Promise<RankRewardEvaluation> {
    const ranks = await this.prisma.rank.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    const users = await this.prisma.user.findMany({
      where: { isActive: true, role: Role.USER },
      select: { id: true, name: true },
    });

    const payloads: CommissionPayload[] = [];
    const achievedRecords: RankRewardEvaluation['achievedRecords'] = [];

    for (const user of users) {
      let volume;
      try {
        volume = await this.placementService.getTeamVolume(user.id);
      } catch {
        continue;
      }

      const existingRanks = await this.prisma.userRank.findMany({
        where: { userId: user.id },
        select: { rankId: true },
      });
      const achievedSet = new Set(existingRanks.map((r) => r.rankId));

      for (const rank of ranks) {
        if (achievedSet.has(rank.id)) continue;

        const qualifiesVolume = volume.totalVolume >= rank.minTotalVolume;
        const qualifiesBalance =
          volume.largerSide > 0 && volume.balanceRatio >= rank.minSideRatio;

        if (qualifiesVolume && qualifiesBalance) {
          achievedRecords.push({
            userId: user.id,
            rankId: rank.id,
            rankName: rank.name,
            leftVolume: volume.leftVolume,
            rightVolume: volume.rightVolume,
            totalVolume: volume.totalVolume,
            rewardAmount: rank.rewardAmount,
            perkDescription: rank.perkDescription || '',
          });

          if (rank.rewardAmount > 0) {
            payloads.push({
              beneficiaryId: user.id,
              sourceUserId: user.id,
              type: CommissionType.REWARD,
              level: null,
              baseAmount: volume.totalVolume,
              percentage: 100,
              amount: rank.rewardAmount,
              note: `Rank Achieved: ${rank.name} (Left $${volume.leftVolume} / Right $${volume.rightVolume})`,
            });
          }
        }
      }
    }

    return { payloads, achievedRecords };
  }
}

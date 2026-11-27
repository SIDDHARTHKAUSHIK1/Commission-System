import { Module } from '@nestjs/common';
import { PlacementModule } from '../placement/placement.module';
import { DirectSponsorService } from './direct-sponsor/direct-sponsor.service';
import { GenerationBonusService } from './generation-bonus/generation-bonus.service';
import { LevelRoiService } from './level-roi/level-roi.service';
import { TradingProfitService } from './trading-profit/trading-profit.service';
import { RewardsService } from './rewards/rewards.service';
import { CommissionDistributorService } from './commission-distributor/commission-distributor.service';
import { CommissionEngineController } from './commission-engine.controller';

@Module({
  imports: [PlacementModule],
  controllers: [CommissionEngineController],
  providers: [
    DirectSponsorService,
    GenerationBonusService,
    LevelRoiService,
    TradingProfitService,
    RewardsService,
    CommissionDistributorService,
  ],
  exports: [
    DirectSponsorService,
    GenerationBonusService,
    LevelRoiService,
    TradingProfitService,
    RewardsService,
    CommissionDistributorService,
  ],
})
export class CommissionEngineModule {}

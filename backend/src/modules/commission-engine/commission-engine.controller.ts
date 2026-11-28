import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from '../../database/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../../common/constants/commission.constants';
import { CommissionDistributorService } from './commission-distributor/commission-distributor.service';

class TriggerTradingCycleDto {
  @IsString()
  cycleName: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class ReverseCommissionDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

class UpdateRuleDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  percentage: number;
}

@Controller('commissions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CommissionEngineController {
  constructor(
    private prisma: PrismaService,
    private distributor: CommissionDistributorService,
  ) {}

  @Get('my')
  getMyCommissions(@Req() req: any, @Query('type') type?: string) {
    return this.prisma.commissionTransaction.findMany({
      where: {
        beneficiaryId: req.user.id,
        ...(type ? { type } : {}),
      },
      include: {
        sourceUser: {
          select: { id: true, name: true, referralCode: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('all')
  @Roles(Role.ADMIN)
  getAllCommissions(@Query('type') type?: string) {
    return this.prisma.commissionTransaction.findMany({
      where: type ? { type } : undefined,
      include: {
        beneficiary: { select: { id: true, name: true, referralCode: true } },
        sourceUser: { select: { id: true, name: true, referralCode: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  @Get('rules')
  getRules() {
    return this.prisma.commissionRule.findMany({
      orderBy: [{ type: 'asc' }, { level: 'asc' }],
    });
  }

  @Patch('rules/:id')
  @Roles(Role.ADMIN)
  async updateRule(
    @Param('id') id: string,
    @Body() dto: UpdateRuleDto,
    @Req() req: any,
  ) {
    const updated = await this.prisma.commissionRule.update({
      where: { id },
      data: { percentage: dto.percentage },
    });

    await this.prisma.commissionLog.create({
      data: {
        action: 'COMMISSION_RULE_UPDATED',
        details: `Updated ${updated.label} (${updated.key}) to ${dto.percentage}`,
        actorId: req.user.id,
      },
    });

    return updated;
  }

  @Post('trading-cycle')
  @Roles(Role.ADMIN)
  triggerTradingCycle(
    @Body() dto: TriggerTradingCycleDto,
    @Req() req: any,
  ) {
    return this.distributor.distributeTradingProfitCycle(
      req.user.id,
      dto.cycleName,
      dto.notes ?? '',
    );
  }

  @Post('daily-roi-accrual')
  @Roles(Role.ADMIN)
  triggerDailyRoiAccrual(@Req() req: any) {
    return this.distributor.accrueDailyRoi(req.user.id);
  }

  @Post('monthly-roi-payout')
  @Roles(Role.ADMIN)
  triggerMonthlyRoiPayout(@Req() req: any) {
    return this.distributor.creditMonthlyRoiToWallets(req.user.id);
  }

  @Get('trading-cycles')
  @Roles(Role.ADMIN)
  getTradingCycles() {
    return this.prisma.tradingRecord.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post('evaluate-ranks')
  @Roles(Role.ADMIN)
  evaluateRanks(@Req() req: any) {
    return this.distributor.evaluateAndDistributeRankRewards(req.user.id);
  }

  @Post(':id/approve')
  @Roles(Role.ADMIN)
  approveCommission(@Param('id') id: string, @Req() req: any) {
    return this.distributor.approveCommission(id, req.user.id);
  }

  @Post(':id/reverse')
  @Roles(Role.ADMIN)
  reverseCommission(
    @Param('id') id: string,
    @Body() dto: ReverseCommissionDto,
    @Req() req: any,
  ) {
    return this.distributor.reverseCommission(
      id,
      req.user.id,
      dto.reason || 'Reversed by administrator',
    );
  }

  @Get('logs')
  @Roles(Role.ADMIN)
  getLogs() {
    return this.prisma.commissionLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}

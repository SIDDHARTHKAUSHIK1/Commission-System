import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../../common/constants/commission.constants';

class RequestWithdrawalDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsEnum(['USD', 'BTC', 'ETH', 'RNB'])
  payoutMethod: 'USD' | 'BTC' | 'ETH' | 'RNB';

  @IsString()
  payoutDetails: string;
}

class ProcessWithdrawalDto {
  @IsEnum(['APPROVE', 'REJECT'])
  action: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  adminNote?: string;
}

@Controller('wallet')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WalletController {
  constructor(private walletService: WalletService) {}

  @Get('my')
  getMyWallet(@Req() req: any) {
    return this.walletService.getMyWallet(req.user.id);
  }

  @Post('withdraw')
  requestWithdrawal(@Req() req: any, @Body() dto: RequestWithdrawalDto) {
    return this.walletService.requestWithdrawal(
      req.user.id,
      dto.amount,
      dto.payoutMethod,
      dto.payoutDetails,
    );
  }

  @Get('admin/withdrawals')
  @Roles(Role.ADMIN)
  getAllWithdrawals(@Query('status') status?: string) {
    return this.walletService.getAllWithdrawals(status);
  }

  @Post('admin/withdrawals/:id/process')
  @Roles(Role.ADMIN)
  processWithdrawal(
    @Param('id') id: string,
    @Body() dto: ProcessWithdrawalDto,
    @Req() req: any,
  ) {
    return this.walletService.processWithdrawal(
      id,
      dto.action,
      dto.adminNote || '',
      req.user.id,
    );
  }

  @Get('admin/transactions')
  @Roles(Role.ADMIN)
  getAllTransactions() {
    return this.walletService.getAllWalletTransactions();
  }
}

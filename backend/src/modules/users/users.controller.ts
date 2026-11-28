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
import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { KycStatus, Role } from '../../common/constants/commission.constants';

class ToggleActiveDto {
  @IsBoolean()
  isActive: boolean;
}

class UpdateKycDto {
  @IsEnum(['PENDING', 'VERIFIED', 'REJECTED'])
  kycStatus: KycStatus;
}

class SubmitKycDto {
  @IsString()
  @MinLength(2)
  documentType: string;

  @IsString()
  @MinLength(3)
  documentNumber: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get('referrals')
  getDirectReferrals(@Req() req: any) {
    return this.usersService.getDirectReferrals(req.user.id);
  }

  @Get('sponsor-tree')
  getSponsorTree(@Req() req: any, @Query('userId') userId?: string) {
    const targetId =
      req.user.role === Role.ADMIN && userId ? userId : req.user.id;
    return this.usersService.getSponsorTree(targetId);
  }

  @Get('team-levels')
  getTeamByLevels(@Req() req: any) {
    return this.usersService.getMyTeamByLevels(req.user.id);
  }

  @Get('my-ranks')
  getMyRanks(@Req() req: any) {
    return this.usersService.getMyRanks(req.user.id);
  }

  @Post('kyc')
  submitKyc(@Req() req: any, @Body() dto: SubmitKycDto) {
    return this.usersService.submitKyc(
      req.user.id,
      dto.documentType,
      dto.documentNumber,
      dto.notes || '',
    );
  }

  @Get('admin/all')
  @Roles(Role.ADMIN)
  getAllUsers() {
    return this.usersService.getAllUsers();
  }

  @Patch('admin/:id/status')
  @Roles(Role.ADMIN)
  toggleStatus(@Param('id') id: string, @Body() dto: ToggleActiveDto) {
    return this.usersService.toggleUserActive(id, dto.isActive);
  }

  @Patch('admin/:id/kyc')
  @Roles(Role.ADMIN)
  updateKyc(@Param('id') id: string, @Body() dto: UpdateKycDto) {
    return this.usersService.updateKycStatus(id, dto.kycStatus);
  }
}

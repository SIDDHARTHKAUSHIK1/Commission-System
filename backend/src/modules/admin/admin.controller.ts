import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../../common/constants/commission.constants';

class CreateRankDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(0)
  minTotalVolume: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  minSideRatio: number;

  @IsNumber()
  @Min(0)
  rewardAmount: number;

  @IsOptional()
  @IsString()
  perkDescription?: string;

  @IsOptional()
  @IsString()
  badgeColor?: string;

  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

class UpdateRankDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minTotalVolume?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  minSideRatio?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  rewardAmount?: number;

  @IsOptional()
  @IsString()
  perkDescription?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class UpdateUserRankPerkDto {
  @IsEnum(['NONE', 'PENDING', 'FULFILLED'])
  perkStatus: 'NONE' | 'PENDING' | 'FULFILLED';
}

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(private adminService: AdminService) {}

  @Get('report')
  getFinancialReport() {
    return this.adminService.getFinancialReport();
  }

  @Get('ranks')
  getRanks() {
    return this.adminService.getRanks();
  }

  @Post('ranks')
  createRank(@Body() dto: CreateRankDto) {
    return this.adminService.createRank(dto);
  }

  @Patch('ranks/:id')
  updateRank(@Param('id') id: string, @Body() dto: UpdateRankDto) {
    return this.adminService.updateRank(id, dto);
  }

  @Get('rank-achievements')
  getRankAchievements() {
    return this.adminService.getRankAchievements();
  }

  @Patch('user-ranks/:id/perk')
  updateUserRankPerk(
    @Param('id') id: string,
    @Body() dto: UpdateUserRankPerkDto,
  ) {
    return this.adminService.updateUserRankPerk(id, dto.perkStatus);
  }
}

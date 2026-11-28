import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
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
import { PackagesService } from './packages.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../../common/constants/commission.constants';

class CreatePackageDto {
  @IsString()
  name: string;

  @IsNumber()
  @Min(1)
  amount: number;

  @IsNumber()
  @Min(0.1)
  @Max(100)
  monthlyRoiPercent: number;

  @IsOptional()
  @IsString()
  description?: string;
}

class UpdatePackageDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  amount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(100)
  monthlyRoiPercent?: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class PurchasePackageDto {
  @IsString()
  packageId: string;

  @IsOptional()
  @IsEnum(['USD', 'BTC', 'ETH', 'RNB'])
  paymentMethod?: 'USD' | 'BTC' | 'ETH' | 'RNB';

  @IsOptional()
  @IsString()
  paymentReference?: string;

  @IsOptional()
  @IsBoolean()
  instantActivate?: boolean;
}

@Controller('packages')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PackagesController {
  constructor(private packagesService: PackagesService) {}

  @Get()
  getActivePackages() {
    return this.packagesService.getActivePackages();
  }

  @Get('admin/all')
  @Roles(Role.ADMIN)
  getAllPackages() {
    return this.packagesService.getAllPackages();
  }

  @Post()
  @Roles(Role.ADMIN)
  createPackage(@Body() dto: CreatePackageDto) {
    return this.packagesService.createPackage(dto);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  updatePackage(@Param('id') id: string, @Body() dto: UpdatePackageDto) {
    return this.packagesService.updatePackage(id, dto);
  }

  @Get('my')
  getMyPackages(@Req() req: any) {
    return this.packagesService.getMyPackages(req.user.id);
  }

  @Post('purchase')
  purchasePackage(@Req() req: any, @Body() dto: PurchasePackageDto) {
    return this.packagesService.purchasePackage(
      req.user.id,
      dto.packageId,
      dto.instantActivate ?? false,
      dto.paymentMethod ?? 'USD',
      dto.paymentReference ?? '',
    );
  }

  @Get('activations')
  @Roles(Role.ADMIN)
  getAllActivations() {
    return this.packagesService.getAllActivations();
  }

  @Post('activations/:id/approve')
  @Roles(Role.ADMIN)
  approveActivation(@Param('id') id: string, @Req() req: any) {
    return this.packagesService.approveActivation(id, req.user.id);
  }
}

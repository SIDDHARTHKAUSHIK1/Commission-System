import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PlacementService } from './placement.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ManualPlacementDto } from './dto/manual-placement.dto';
import { AutoPlacementDto } from './dto/auto-placement.dto';
import { Role } from '../../common/constants/commission.constants';

@Controller('placement')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PlacementController {
  constructor(private placementService: PlacementService) {}

  @Get('my-positions')
  getMyPositions(@Req() req: any) {
    return this.placementService.getDirectPositions(req.user.id);
  }

  @Get('my-volume')
  getMyVolume(@Req() req: any) {
    return this.placementService.getTeamVolume(req.user.id);
  }

  @Get('tree')
  getTree(@Req() req: any, @Query('userId') userId?: string) {
    const targetUserId =
      req.user.role === Role.ADMIN && userId ? userId : req.user.id;
    return this.placementService.getPlacementTree(targetUserId);
  }

  @Get('unplaced')
  @Roles(Role.ADMIN)
  getUnplaced() {
    return this.placementService.getUnplacedUsers();
  }

  @Post('auto')
  @Roles(Role.ADMIN)
  autoPlace(@Body() body: AutoPlacementDto) {
    return this.placementService.autoPlaceUser(body.userId, body.parentUserId);
  }

  @Post('manual')
  @Roles(Role.ADMIN)
  manualPlace(@Body() dto: ManualPlacementDto) {
    return this.placementService.manualPlaceUser(
      dto.userId,
      dto.parentUserId,
      dto.side,
    );
  }
}

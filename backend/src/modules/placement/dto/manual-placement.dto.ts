import { IsEnum, IsNotEmpty, IsString } from 'class-validator';

export class ManualPlacementDto {
  @IsString()
  @IsNotEmpty()
  userId: string;

  @IsString()
  @IsNotEmpty()
  parentUserId: string;

  @IsEnum(['LEFT', 'RIGHT'])
  side: 'LEFT' | 'RIGHT';
}

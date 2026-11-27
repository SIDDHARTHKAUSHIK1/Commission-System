import { IsNotEmpty, IsString } from 'class-validator';

export class AutoPlacementDto {
  @IsString()
  @IsNotEmpty()
  userId: string;

  @IsString()
  @IsNotEmpty()
  parentUserId: string;
}

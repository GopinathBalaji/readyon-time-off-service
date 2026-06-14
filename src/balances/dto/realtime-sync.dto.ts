import { IsNotEmpty, IsString } from 'class-validator';

export class RealtimeSyncDto {
  @IsString()
  @IsNotEmpty()
  employeeId: string;

  @IsString()
  @IsNotEmpty()
  locationId: string;
}

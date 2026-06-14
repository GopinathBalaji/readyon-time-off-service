import { Type } from 'class-transformer';
import { IsNumber, Min } from 'class-validator';

export class HcmDaysDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0.25)
  days: number;
}

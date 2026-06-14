import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, ValidateNested } from 'class-validator';
import { HcmBalanceInputDto } from './hcm-balance-input.dto';

export class SeedHcmBalancesDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => HcmBalanceInputDto)
  balances: HcmBalanceInputDto[];
}

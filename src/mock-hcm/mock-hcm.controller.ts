import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { HcmDaysDto } from './dto/hcm-days.dto';
import { SeedHcmBalancesDto } from './dto/seed-hcm-balances.dto';
import { MockHcmService } from './mock-hcm.service';

@Controller('mock-hcm')
export class MockHcmController {
  constructor(private readonly hcm: MockHcmService) {}

  @Post('balances/seed')
  seedBalances(@Body() dto: SeedHcmBalancesDto) {
    return this.hcm.seedBalances(dto.balances);
  }

  @Get('balances')
  getAllBalances() {
    return this.hcm.getAllBalances();
  }

  @Get('balances/:employeeId/:locationId')
  getBalance(
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
  ) {
    return this.hcm.getBalance(employeeId, locationId);
  }

  @Post('balances/:employeeId/:locationId/debit')
  debit(
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
    @Body() dto: HcmDaysDto,
  ) {
    return this.hcm.debit(employeeId, locationId, dto.days);
  }

  @Post('balances/:employeeId/:locationId/credit')
  credit(
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
    @Body() dto: HcmDaysDto,
  ) {
    return this.hcm.credit(employeeId, locationId, dto.days);
  }
}

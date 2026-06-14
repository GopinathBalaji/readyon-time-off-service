import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { RealtimeSyncDto } from './dto/realtime-sync.dto';
import { BalancesService } from './balances.service';

@Controller('balances')
export class BalancesController {
  constructor(private readonly balances: BalancesService) {}

  @Get(':employeeId/:locationId')
  getBalance(
    @Param('employeeId') employeeId: string,
    @Param('locationId') locationId: string,
  ) {
    return this.balances.getBalance(employeeId, locationId);
  }

  @Post('sync/realtime')
  syncRealtime(@Body() dto: RealtimeSyncDto) {
    return this.balances.syncRealtime(dto.employeeId, dto.locationId);
  }

  @Post('sync/batch')
  syncBatch() {
    return this.balances.syncBatch();
  }
}

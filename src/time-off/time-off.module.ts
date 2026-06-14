import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Balance } from '../balances/balance.entity';
import { BalancesModule } from '../balances/balances.module';
import { MockHcmModule } from '../mock-hcm/mock-hcm.module';
import { TimeOffController } from './time-off.controller';
import { TimeOffRequest } from './time-off-request.entity';
import { TimeOffService } from './time-off.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TimeOffRequest, Balance]),
    MockHcmModule,
    BalancesModule,
  ],
  controllers: [TimeOffController],
  providers: [TimeOffService],
})
export class TimeOffModule {}

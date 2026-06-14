import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MockHcmService } from '../mock-hcm/mock-hcm.service';
import { BalanceResponse, toBalanceResponse } from './balance-response';
import { Balance } from './balance.entity';

@Injectable()
export class BalancesService {
  constructor(
    @InjectRepository(Balance)
    private readonly balances: Repository<Balance>,
    private readonly hcm: MockHcmService,
  ) {}

  async getBalance(
    employeeId: string,
    locationId: string,
  ): Promise<BalanceResponse> {
    const existing = await this.balances.findOneBy({ employeeId, locationId });

    if (existing) {
      return toBalanceResponse(existing);
    }

    return this.syncRealtime(employeeId, locationId);
  }

  async syncRealtime(
    employeeId: string,
    locationId: string,
  ): Promise<BalanceResponse> {
    const hcmBalance = await this.hcm.getBalance(employeeId, locationId);
    const balance = await this.saveHcmSnapshot(
      hcmBalance.employeeId,
      hcmBalance.locationId,
      hcmBalance.availableDays,
    );

    return toBalanceResponse(balance);
  }

  async syncBatch(): Promise<{ synced: number; balances: BalanceResponse[] }> {
    const hcmBalances = await this.hcm.getAllBalances();
    const syncedBalances: BalanceResponse[] = [];

    for (const hcmBalance of hcmBalances) {
      const balance = await this.saveHcmSnapshot(
        hcmBalance.employeeId,
        hcmBalance.locationId,
        hcmBalance.availableDays,
      );

      syncedBalances.push(toBalanceResponse(balance));
    }

    return {
      synced: syncedBalances.length,
      balances: syncedBalances,
    };
  }

  private async saveHcmSnapshot(
    employeeId: string,
    locationId: string,
    hcmAvailableDays: number,
  ): Promise<Balance> {
    const balance =
      (await this.balances.findOneBy({ employeeId, locationId })) ??
      this.balances.create({
        employeeId,
        locationId,
        reservedDays: 0,
      });

    // Sync refreshes HCM data, but pending ReadyOn reservations stay intact.
    balance.hcmAvailableDays = hcmAvailableDays;
    balance.lastSyncedAt = new Date();

    return this.balances.save(balance);
  }
}

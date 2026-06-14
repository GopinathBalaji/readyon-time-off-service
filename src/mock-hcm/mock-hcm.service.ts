import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HcmBalanceInputDto } from './dto/hcm-balance-input.dto';
import { MockHcmBalance } from './mock-hcm-balance.entity';

@Injectable()
export class MockHcmService {
  constructor(
    @InjectRepository(MockHcmBalance)
    private readonly balances: Repository<MockHcmBalance>,
  ) {}

  async seedBalances(inputs: HcmBalanceInputDto[]): Promise<MockHcmBalance[]> {
    const saved: MockHcmBalance[] = [];

    for (const input of inputs) {
      // Re-seeding the same employee/location keeps demos and tests easy to reset.
      const balance =
        (await this.balances.findOneBy({
          employeeId: input.employeeId,
          locationId: input.locationId,
        })) ?? this.balances.create(input);

      balance.availableDays = input.availableDays;
      saved.push(await this.balances.save(balance));
    }

    return saved;
  }

  async getAllBalances(): Promise<MockHcmBalance[]> {
    return this.balances.find({
      order: {
        employeeId: 'ASC',
        locationId: 'ASC',
      },
    });
  }

  async getBalance(
    employeeId: string,
    locationId: string,
  ): Promise<MockHcmBalance> {
    const balance = await this.balances.findOneBy({ employeeId, locationId });

    if (!balance) {
      throw new NotFoundException(
        `No HCM balance found for employee ${employeeId} at location ${locationId}.`,
      );
    }

    return balance;
  }

  async debit(
    employeeId: string,
    locationId: string,
    days: number,
  ): Promise<MockHcmBalance> {
    const balance = await this.getBalance(employeeId, locationId);

    // Real HCMs should reject overdraws; ReadyOn still checks first defensively.
    if (balance.availableDays < days) {
      throw new ConflictException('HCM rejected the debit: insufficient balance.');
    }

    balance.availableDays -= days;
    return this.balances.save(balance);
  }

  async credit(
    employeeId: string,
    locationId: string,
    days: number,
  ): Promise<MockHcmBalance> {
    const balance = await this.getBalance(employeeId, locationId);

    // Used when an already-approved request is cancelled.
    balance.availableDays += days;
    return this.balances.save(balance);
  }
}

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Balance } from './balance.entity';
import { BalancesService } from './balances.service';
import { MockHcmBalance } from '../mock-hcm/mock-hcm-balance.entity';
import { MockHcmService } from '../mock-hcm/mock-hcm.service';

async function createModule(): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      TypeOrmModule.forRoot({
        type: 'sqlite',
        // Each spec starts with a clean in-memory database.
        database: ':memory:',
        entities: [Balance, MockHcmBalance],
        synchronize: true,
        dropSchema: true,
        retryAttempts: 0,
      }),
      TypeOrmModule.forFeature([Balance, MockHcmBalance]),
    ],
    providers: [MockHcmService, BalancesService],
  }).compile();
}

describe('BalancesService', () => {
  let moduleRef: TestingModule;
  let hcm: MockHcmService;
  let balances: BalancesService;
  let balanceRepo: Repository<Balance>;

  beforeEach(async () => {
    moduleRef = await createModule();
    hcm = moduleRef.get(MockHcmService);
    balances = moduleRef.get(BalancesService);
    balanceRepo = moduleRef.get(getRepositoryToken(Balance));
  });

  afterEach(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it('syncs one balance from the realtime HCM API', async () => {
    await hcm.seedBalances([
      {
        employeeId: 'emp-1',
        locationId: 'loc-1',
        availableDays: 6,
      },
    ]);

    const balance = await balances.syncRealtime('emp-1', 'loc-1');

    expect(balance.hcmAvailableDays).toBe(6);
    expect(balance.reservedDays).toBe(0);
    expect(balance.availableDays).toBe(6);
  });

  it('batch syncs all HCM balances', async () => {
    await hcm.seedBalances([
      {
        employeeId: 'emp-1',
        locationId: 'loc-1',
        availableDays: 6,
      },
      {
        employeeId: 'emp-2',
        locationId: 'loc-2',
        availableDays: 12,
      },
    ]);

    const result = await balances.syncBatch();

    expect(result.synced).toBe(2);
    expect(result.balances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          employeeId: 'emp-1',
          locationId: 'loc-1',
          hcmAvailableDays: 6,
        }),
        expect.objectContaining({
          employeeId: 'emp-2',
          locationId: 'loc-2',
          hcmAvailableDays: 12,
        }),
      ]),
    );
  });

  it('preserves reservations when batch sync refreshes HCM availability', async () => {
    await hcm.seedBalances([
      {
        employeeId: 'emp-1',
        locationId: 'loc-1',
        availableDays: 10,
      },
    ]);

    await balances.syncRealtime('emp-1', 'loc-1');
    // Simulate a pending request without bringing in TimeOffService here.
    await balanceRepo.update(
      {
        employeeId: 'emp-1',
        locationId: 'loc-1',
      },
      {
        reservedDays: 3,
      },
    );
    // Simulate an external HCM event, like an anniversary balance refresh.
    await hcm.credit('emp-1', 'loc-1', 2);

    const result = await balances.syncBatch();

    expect(result.balances[0]).toEqual(
      expect.objectContaining({
        hcmAvailableDays: 12,
        reservedDays: 3,
        availableDays: 9,
      }),
    );
  });
});

import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Balance } from '../balances/balance.entity';
import { BalancesService } from '../balances/balances.service';
import { MockHcmBalance } from '../mock-hcm/mock-hcm-balance.entity';
import { MockHcmService } from '../mock-hcm/mock-hcm.service';
import { TimeOffRequest } from './time-off-request.entity';
import { TimeOffService } from './time-off.service';
import { TimeOffStatus } from './time-off-status.enum';

async function createModule(): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      TypeOrmModule.forRoot({
        type: 'sqlite',
        // Fast, isolated database for each test case.
        database: ':memory:',
        entities: [Balance, TimeOffRequest, MockHcmBalance],
        synchronize: true,
        dropSchema: true,
        retryAttempts: 0,
      }),
      TypeOrmModule.forFeature([Balance, TimeOffRequest, MockHcmBalance]),
    ],
    providers: [MockHcmService, BalancesService, TimeOffService],
  }).compile();
}

describe('TimeOffService', () => {
  let moduleRef: TestingModule;
  let timeOff: TimeOffService;
  let hcm: MockHcmService;
  let balances: BalancesService;

  beforeEach(async () => {
    moduleRef = await createModule();
    timeOff = moduleRef.get(TimeOffService);
    hcm = moduleRef.get(MockHcmService);
    balances = moduleRef.get(BalancesService);

    await hcm.seedBalances([
      {
        employeeId: 'emp-1',
        locationId: 'loc-1',
        availableDays: 10,
      },
    ]);
  });

  afterEach(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it('creates a pending request and reserves local balance', async () => {
    const request = await timeOff.createRequest({
      employeeId: 'emp-1',
      locationId: 'loc-1',
      days: 2,
    });

    const balance = await balances.getBalance('emp-1', 'loc-1');

    expect(request.status).toBe(TimeOffStatus.PendingManagerApproval);
    expect(balance.hcmAvailableDays).toBe(10);
    expect(balance.reservedDays).toBe(2);
    expect(balance.availableDays).toBe(8);
  });

  it('rejects a request when local available balance is insufficient', async () => {
    await expect(
      timeOff.createRequest({
        employeeId: 'emp-1',
        locationId: 'loc-1',
        days: 11,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects a request for an invalid employee and location combination', async () => {
    await expect(
      timeOff.createRequest({
        employeeId: 'missing',
        locationId: 'loc-1',
        days: 1,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('approves a request after rechecking HCM and releases the reservation', async () => {
    const request = await timeOff.createRequest({
      employeeId: 'emp-1',
      locationId: 'loc-1',
      days: 2,
    });

    const approved = await timeOff.approveRequest(request.id);
    const balance = await balances.getBalance('emp-1', 'loc-1');
    const hcmBalance = await hcm.getBalance('emp-1', 'loc-1');

    expect(approved.status).toBe(TimeOffStatus.Approved);
    expect(balance.hcmAvailableDays).toBe(8);
    expect(balance.reservedDays).toBe(0);
    expect(balance.availableDays).toBe(8);
    expect(hcmBalance.availableDays).toBe(8);
  });

  it('fails approval defensively when HCM balance changes independently', async () => {
    const request = await timeOff.createRequest({
      employeeId: 'emp-1',
      locationId: 'loc-1',
      days: 8,
    });

    // Another system changed HCM after ReadyOn created the pending request.
    await hcm.debit('emp-1', 'loc-1', 5);

    await expect(timeOff.approveRequest(request.id)).rejects.toBeInstanceOf(
      ConflictException,
    );

    const failedRequest = await timeOff.getRequest(request.id);
    const balance = await balances.getBalance('emp-1', 'loc-1');

    expect(failedRequest.status).toBe(TimeOffStatus.Failed);
    expect(failedRequest.failureReason).toContain('HCM balance changed');
    expect(balance.hcmAvailableDays).toBe(5);
    expect(balance.reservedDays).toBe(0);
    expect(balance.availableDays).toBe(5);
  });

  it('rejects a pending request and releases reserved days', async () => {
    const request = await timeOff.createRequest({
      employeeId: 'emp-1',
      locationId: 'loc-1',
      days: 4,
    });

    const rejected = await timeOff.rejectRequest(request.id);
    const balance = await balances.getBalance('emp-1', 'loc-1');

    expect(rejected.status).toBe(TimeOffStatus.Rejected);
    expect(balance.reservedDays).toBe(0);
    expect(balance.availableDays).toBe(10);
  });

  it('cancels a pending request and releases reserved days', async () => {
    const request = await timeOff.createRequest({
      employeeId: 'emp-1',
      locationId: 'loc-1',
      days: 3,
    });

    const cancelled = await timeOff.cancelRequest(request.id);
    const balance = await balances.getBalance('emp-1', 'loc-1');

    expect(cancelled.status).toBe(TimeOffStatus.Cancelled);
    expect(balance.reservedDays).toBe(0);
    expect(balance.availableDays).toBe(10);
  });

  it('cancels an approved request by crediting HCM back', async () => {
    const request = await timeOff.createRequest({
      employeeId: 'emp-1',
      locationId: 'loc-1',
      days: 2,
    });
    await timeOff.approveRequest(request.id);

    const cancelled = await timeOff.cancelRequest(request.id);
    const hcmBalance = await hcm.getBalance('emp-1', 'loc-1');
    const balance = await balances.getBalance('emp-1', 'loc-1');

    expect(cancelled.status).toBe(TimeOffStatus.Cancelled);
    expect(hcmBalance.availableDays).toBe(10);
    expect(balance.hcmAvailableDays).toBe(10);
  });
});

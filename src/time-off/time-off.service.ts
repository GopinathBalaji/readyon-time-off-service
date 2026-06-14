import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Balance } from '../balances/balance.entity';
import { MockHcmService } from '../mock-hcm/mock-hcm.service';
import { CreateTimeOffRequestDto } from './dto/create-time-off-request.dto';
import { TimeOffRequest } from './time-off-request.entity';
import { TimeOffStatus } from './time-off-status.enum';

type ApprovalResult =
  | { approved: true; request: TimeOffRequest }
  | { approved: false; reason: string };

@Injectable()
export class TimeOffService {
  constructor(
    @InjectRepository(TimeOffRequest)
    private readonly requests: Repository<TimeOffRequest>,
    @InjectRepository(Balance)
    private readonly balances: Repository<Balance>,
    private readonly dataSource: DataSource,
    private readonly hcm: MockHcmService,
  ) {}

  async createRequest(dto: CreateTimeOffRequestDto): Promise<TimeOffRequest> {
    // A missing HCM balance means the employee/location combination is invalid.
    const hcmBalance = await this.hcm.getBalance(dto.employeeId, dto.locationId);

    return this.dataSource.transaction(async (manager) => {
      const balanceRepo = manager.getRepository(Balance);
      const requestRepo = manager.getRepository(TimeOffRequest);
      const balance = await this.findOrCreateBalance(
        balanceRepo,
        dto.employeeId,
        dto.locationId,
      );
      this.applyHcmSnapshot(balance, hcmBalance.availableDays);

      if (!this.hasEnoughAvailableDays(balance, dto.days)) {
        throw new ConflictException('Insufficient available balance.');
      }

      // Reserve locally now; do not debit HCM until the manager approves.
      balance.reservedDays += dto.days;
      await balanceRepo.save(balance);

      const request = requestRepo.create({
        employeeId: dto.employeeId,
        locationId: dto.locationId,
        days: dto.days,
        startDate: dto.startDate ?? null,
        endDate: dto.endDate ?? null,
        status: TimeOffStatus.PendingManagerApproval,
        failureReason: null,
      });

      return requestRepo.save(request);
    });
  }

  async getRequest(id: string): Promise<TimeOffRequest> {
    return this.getRequestOrThrow(this.requests, id);
  }

  async approveRequest(id: string): Promise<TimeOffRequest> {
    const result = await this.dataSource.transaction<ApprovalResult>(
      async (manager) => {
        const requestRepo = manager.getRepository(TimeOffRequest);
        const balanceRepo = manager.getRepository(Balance);
        const request = await this.getRequestOrThrow(requestRepo, id);

        this.ensurePending(request);

        // HCM may have changed since creation, so approval always re-checks it.
        const latestHcmBalance = await this.hcm.getBalance(
          request.employeeId,
          request.locationId,
        );
        const balance = await this.findOrCreateBalance(
          balanceRepo,
          request.employeeId,
          request.locationId,
        );
        this.applyHcmSnapshot(balance, latestHcmBalance.availableDays);

        if (!this.hasEnoughAvailableDays(balance, request.days, request.days)) {
          const reason =
            'HCM balance changed before approval; insufficient balance remains.';
          return this.failApproval(
            requestRepo,
            balanceRepo,
            request,
            balance,
            reason,
          );
        }

        try {
          const hcmAfterDebit = await this.hcm.debit(
            request.employeeId,
            request.locationId,
            request.days,
          );

          this.applyHcmSnapshot(balance, hcmAfterDebit.availableDays);
          this.releaseReservation(balance, request.days);
          await balanceRepo.save(balance);

          request.status = TimeOffStatus.Approved;
          request.failureReason = null;
          return { approved: true, request: await requestRepo.save(request) };
        } catch (error) {
          const reason =
            error instanceof Error
              ? `HCM rejected approval: ${error.message}`
              : 'HCM rejected approval.';
          return this.failApproval(
            requestRepo,
            balanceRepo,
            request,
            balance,
            reason,
          );
        }
      },
    );

    if (!result.approved) {
      throw new ConflictException(result.reason);
    }

    return result.request;
  }

  async rejectRequest(id: string): Promise<TimeOffRequest> {
    return this.closePendingRequest(id, TimeOffStatus.Rejected);
  }

  async cancelRequest(id: string): Promise<TimeOffRequest> {
    const request = await this.getRequest(id);

    if (request.status === TimeOffStatus.Approved) {
      // Approved requests already debited HCM, so cancellation credits HCM back.
      const hcmBalance = await this.hcm.credit(
        request.employeeId,
        request.locationId,
        request.days,
      );

      request.status = TimeOffStatus.Cancelled;
      await this.requests.save(request);

      const localBalance = await this.findOrCreateBalance(
        this.balances,
        request.employeeId,
        request.locationId,
      );

      this.applyHcmSnapshot(localBalance, hcmBalance.availableDays);
      await this.balances.save(localBalance);

      return request;
    }

    return this.closePendingRequest(id, TimeOffStatus.Cancelled);
  }

  private async closePendingRequest(
    id: string,
    status: TimeOffStatus.Rejected | TimeOffStatus.Cancelled,
  ): Promise<TimeOffRequest> {
    return this.dataSource.transaction(async (manager) => {
      const requestRepo = manager.getRepository(TimeOffRequest);
      const balanceRepo = manager.getRepository(Balance);
      const request = await this.getRequestOrThrow(requestRepo, id);

      this.ensurePending(request);

      const balance = await balanceRepo.findOneBy({
        employeeId: request.employeeId,
        locationId: request.locationId,
      });

      if (balance) {
        // Rejection/cancellation frees the hold because nothing is filed in HCM.
        this.releaseReservation(balance, request.days);
        await balanceRepo.save(balance);
      }

      request.status = status;
      request.failureReason = null;
      return requestRepo.save(request);
    });
  }

  private async getRequestOrThrow(
    requestRepo: Repository<TimeOffRequest>,
    id: string,
  ): Promise<TimeOffRequest> {
    const request = await requestRepo.findOneBy({ id });

    if (!request) {
      throw new NotFoundException(`Time-off request ${id} was not found.`);
    }

    return request;
  }

  private ensurePending(request: TimeOffRequest): void {
    if (request.status !== TimeOffStatus.PendingManagerApproval) {
      throw new BadRequestException(
        `Request ${request.id} is ${request.status} and cannot be changed.`,
      );
    }
  }

  private async findOrCreateBalance(
    balanceRepo: Repository<Balance>,
    employeeId: string,
    locationId: string,
  ): Promise<Balance> {
    return (
      (await balanceRepo.findOneBy({ employeeId, locationId })) ??
      balanceRepo.create({
        employeeId,
        locationId,
        reservedDays: 0,
      })
    );
  }

  private applyHcmSnapshot(balance: Balance, hcmAvailableDays: number): void {
    // We only copy the HCM number; local reservations remain ReadyOn-owned.
    balance.hcmAvailableDays = hcmAvailableDays;
    balance.lastSyncedAt = new Date();
  }

  private hasEnoughAvailableDays(
    balance: Balance,
    days: number,
    ignoredReservedDays = 0,
  ): boolean {
    // During approval, ignore this request's own hold so it does not block itself.
    const reservedDays = Math.max(0, balance.reservedDays - ignoredReservedDays);

    return balance.hcmAvailableDays - reservedDays >= days;
  }

  private releaseReservation(balance: Balance, days: number): void {
    balance.reservedDays = Math.max(0, balance.reservedDays - days);
  }

  private async failApproval(
    requestRepo: Repository<TimeOffRequest>,
    balanceRepo: Repository<Balance>,
    request: TimeOffRequest,
    balance: Balance,
    reason: string,
  ): Promise<ApprovalResult> {
    // Keep the failed request for audit, but release its reservation immediately.
    this.releaseReservation(balance, request.days);
    await balanceRepo.save(balance);

    request.status = TimeOffStatus.Failed;
    request.failureReason = reason;
    await requestRepo.save(request);

    return { approved: false, reason };
  }
}

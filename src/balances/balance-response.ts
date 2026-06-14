import { Balance } from './balance.entity';

export type BalanceResponse = {
  employeeId: string;
  locationId: string;
  hcmAvailableDays: number;
  reservedDays: number;
  availableDays: number;
  isOverReserved: boolean;
  lastSyncedAt: Date | null;
};

export function toBalanceResponse(balance: Balance): BalanceResponse {
  // Employee-visible balance is HCM availability minus pending ReadyOn holds.
  const availableDays = balance.hcmAvailableDays - balance.reservedDays;

  return {
    employeeId: balance.employeeId,
    locationId: balance.locationId,
    hcmAvailableDays: balance.hcmAvailableDays,
    reservedDays: balance.reservedDays,
    availableDays,
    isOverReserved: availableDays < 0,
    lastSyncedAt: balance.lastSyncedAt,
  };
}

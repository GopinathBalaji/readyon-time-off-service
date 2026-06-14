import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity()
export class Balance {
  @PrimaryColumn()
  employeeId: string;

  @PrimaryColumn()
  locationId: string;

  // Last balance sent by HCM. HCM is still the source of truth.
  @Column({ type: 'real', default: 0 })
  hcmAvailableDays: number;

  // Days held by pending ReadyOn requests that managers have not approved yet.
  @Column({ type: 'real', default: 0 })
  reservedDays: number;

  @Column({ type: 'datetime', nullable: true })
  lastSyncedAt: Date | null;
}

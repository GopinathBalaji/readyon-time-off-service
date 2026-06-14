import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity()
export class MockHcmBalance {
  @PrimaryColumn()
  employeeId: string;

  @PrimaryColumn()
  locationId: string;

  // This table stands in for Workday/SAP during tests and local demos.
  @Column({ type: 'real', default: 0 })
  availableDays: number;

  @UpdateDateColumn()
  updatedAt: Date;
}

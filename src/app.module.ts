import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { mkdirSync } from "fs";
import { dirname } from "path";
import { Balance } from "./balances/balance.entity";
import { BalancesModule } from "./balances/balances.module";
import { MockHcmBalance } from "./mock-hcm/mock-hcm-balance.entity";
import { MockHcmModule } from "./mock-hcm/mock-hcm.module";
import { TimeOffRequest } from "./time-off/time-off-request.entity";
import { TimeOffModule } from "./time-off/time-off.module";

const databasePath =
  process.env.DATABASE_PATH ??
  (process.env.NODE_ENV === "test" ? ":memory:" : "data/timeoff.sqlite");

// This local SQLite should work immediately after npm install.
if (databasePath !== ":memory:") {
  mkdirSync(dirname(databasePath), { recursive: true });
}

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: "sqlite",
      database: databasePath,
      entities: [Balance, TimeOffRequest, MockHcmBalance],
      // Production should use migrations.
      synchronize: true,
      dropSchema: process.env.NODE_ENV === "test",
      retryAttempts: 0,
    }),
    MockHcmModule,
    BalancesModule,
    TimeOffModule,
  ],
})
export class AppModule {}

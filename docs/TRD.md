# Technical Requirement Document: Time-Off Microservice

## 1. Summary

ReadyOn needs a time-off microservice that lets employees request time off while keeping balances aligned with an external Human Capital Management system. The HCM remains the source of truth, but ReadyOn needs fast request feedback, manager approval workflows, and defensive checks because HCM balances can change outside ReadyOn.

This implementation provides a NestJS REST service backed by SQLite. It stores local balance snapshots, local reservations for pending requests, time-off request state, and a mock HCM service used for testing and local development.

## 2. Goals

- Show the current local view of a balance per employee and location.
- Sync one balance from HCM through a realtime endpoint.
- Sync all HCM balances through a batch endpoint.
- Create, approve, reject, and cancel time-off requests.
- Reserve days locally while a request is pending manager approval.
- Re-check HCM during approval before debiting the HCM balance.
- Preserve local reservations when batch sync refreshes HCM data.
- Provide mock HCM endpoints with realistic success and failure behavior.
- Cover the important lifecycle and sync behavior with automated tests.

## 3. Architecture

The service has three small modules:

- `MockHcmModule`: simulates the external HCM API. It can seed balances, fetch one balance, fetch all balances, debit, and credit balances.
- `BalancesModule`: owns ReadyOn's local balance snapshot and sync endpoints.
- `TimeOffModule`: owns the request lifecycle and coordinates local reservations with HCM debit/credit calls.

SQLite is used for both the ReadyOn tables and the mock HCM tables in this assignment. In production, the mock HCM module would be replaced by an HTTP client for Workday, SAP, or another HCM.

## 4. Data Model

`Balance`

- `employeeId`: employee identifier.
- `locationId`: location identifier.
- `hcmAvailableDays`: last known HCM availability.
- `reservedDays`: days held by pending ReadyOn requests.
- `lastSyncedAt`: timestamp of the last realtime or batch sync.

`TimeOffRequest`

- `id`: generated request identifier.
- `employeeId`, `locationId`: balance dimensions.
- `days`: requested time off.
- `startDate`, `endDate`: optional ISO date metadata.
- `status`: `PENDING_MANAGER_APPROVAL`, `APPROVED`, `REJECTED`, `CANCELLED`, or `FAILED`.
- `failureReason`: stored when approval fails defensively.

`MockHcmBalance`

- `employeeId`, `locationId`: HCM balance dimensions.
- `availableDays`: HCM source-of-truth balance.

## 5. REST API

Balance endpoints:

- `GET /balances/:employeeId/:locationId`
- `POST /balances/sync/realtime`
- `POST /balances/sync/batch`

Time-off endpoints:

- `POST /time-off/requests`
- `GET /time-off/requests/:id`
- `POST /time-off/requests/:id/approve`
- `POST /time-off/requests/:id/reject`
- `POST /time-off/requests/:id/cancel`

Mock HCM endpoints:

- `POST /mock-hcm/balances/seed`
- `GET /mock-hcm/balances`
- `GET /mock-hcm/balances/:employeeId/:locationId`
- `POST /mock-hcm/balances/:employeeId/:locationId/debit`
- `POST /mock-hcm/balances/:employeeId/:locationId/credit`

## 6. Request Lifecycle

1. Employee creates a request.
2. Service checks realtime HCM balance for the employee/location.
3. Service stores or refreshes the local `Balance`.
4. If available days are enough, service increments `reservedDays` and creates a `PENDING_MANAGER_APPROVAL` request.
5. Manager approves.
6. Service re-checks HCM.
7. If HCM still has enough balance after accounting for other local reservations, service debits HCM, releases the local reservation, and marks the request `APPROVED`.
8. If HCM no longer has enough balance, service releases the local reservation, marks the request `FAILED`, and returns a conflict response.

Rejecting or cancelling a pending request releases the reservation. Cancelling an approved request credits the HCM balance back and marks the request `CANCELLED`.

## 7. Balance Sync Strategy

Realtime sync updates one employee/location pair from HCM and preserves local reservations. Batch sync imports the whole mock HCM corpus and also preserves local reservations.

The returned balance includes:

- `hcmAvailableDays`
- `reservedDays`
- `availableDays = hcmAvailableDays - reservedDays`
- `isOverReserved`

`isOverReserved` exposes conflicts caused by outside HCM changes, such as an HCM admin reducing a balance while ReadyOn still has pending reservations.

## 8. Defensive Behavior and Edge Cases

- Invalid employee/location combinations return a not found error from HCM.
- Insufficient balance during request creation returns conflict and does not create a request.
- HCM balance changes between request creation and approval cause the request to become `FAILED`.
- HCM debit rejection is caught and recorded as a failed request.
- Pending rejection and cancellation release reserved days.
- Approved cancellation credits HCM back.
- Batch sync never overwrites local `reservedDays`.

## 9. Alternatives Considered

REST vs GraphQL:

- REST was chosen because this assignment is endpoint-oriented and the workflows map cleanly to commands.
- GraphQL would be useful for a rich UI querying nested request/balance history, but it adds setup and schema complexity that does not improve the core lifecycle logic.

SQLite + TypeORM vs raw SQL:

- TypeORM was chosen because it is idiomatic in NestJS and keeps entity definitions readable.
- Raw SQL would reduce dependencies but would make tests and entity changes more verbose.

Local reservation model vs direct HCM debit on creation:

- Local reservation was chosen so managers can approve based on a held balance without prematurely filing time off in HCM.
- Direct debit on creation would simplify local state but would make rejected requests require HCM reversal and would not match the manager approval workflow.

Single service transaction vs distributed workflow:

- This assignment uses simple local transactions and direct mock HCM calls.
- A production version should add idempotency keys, retries, outbox events, audit logs, and compensating actions for failures between local persistence and external HCM calls.

## 10. Test Strategy

The automated tests focus on regression-prone behavior:

- Creating a pending request reserves balance.
- Insufficient balance is rejected.
- Invalid employee/location combinations are rejected.
- Approval re-checks and debits HCM.
- Independent HCM changes fail approval defensively.
- Rejection and cancellation release reservations.
- Approved cancellation credits HCM back.
- Realtime and batch sync update local balances.
- REST e2e flow covers mock HCM seeding, request creation, balance read, approval, and HCM debit.

Run:

```bash
npm test
npm run test:e2e
npm run test:cov
```

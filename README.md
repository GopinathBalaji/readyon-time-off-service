# ReadyOn Time-Off Microservice

NestJS + SQLite implementation of the ReadyOn take-home assignment. The service manages time-off requests, local balance reservations, HCM realtime sync, HCM batch sync, and mock HCM endpoints for tests.

## Requirements

- Node.js 20 or newer
- npm

## Install

```bash
npm install
```

## Run

```bash
npm run start:dev
```

The API starts on `http://localhost:3000`. By default, SQLite data is stored at `data/timeoff.sqlite`.

To choose a different database:

```bash
DATABASE_PATH=./data/dev.sqlite npm run start:dev
```

On PowerShell:

```powershell
$env:DATABASE_PATH="./data/dev.sqlite"; npm run start:dev
```

## Test and Coverage

```bash
npm test
npm run test:e2e
npm run test:cov
```

Coverage output is written to `coverage/`.
The latest verified summary is in `docs/TEST_COVERAGE.md`.

## API Quick Start

Seed the mock HCM:

```bash
curl -X POST http://localhost:3000/mock-hcm/balances/seed ^
  -H "Content-Type: application/json" ^
  -d "{\"balances\":[{\"employeeId\":\"emp-1\",\"locationId\":\"loc-1\",\"availableDays\":10}]}"
```

Create a time-off request:

```bash
curl -X POST http://localhost:3000/time-off/requests ^
  -H "Content-Type: application/json" ^
  -d "{\"employeeId\":\"emp-1\",\"locationId\":\"loc-1\",\"days\":2,\"startDate\":\"2026-07-01\",\"endDate\":\"2026-07-02\"}"
```

Check the local ReadyOn balance:

```bash
curl http://localhost:3000/balances/emp-1/loc-1
```

Approve a request:

```bash
curl -X POST http://localhost:3000/time-off/requests/{requestId}/approve
```

## Main Endpoints

Balances:

- `GET /balances/:employeeId/:locationId`
- `POST /balances/sync/realtime`
- `POST /balances/sync/batch`

Time off:

- `POST /time-off/requests`
- `GET /time-off/requests/:id`
- `POST /time-off/requests/:id/approve`
- `POST /time-off/requests/:id/reject`
- `POST /time-off/requests/:id/cancel`

Mock HCM:

- `POST /mock-hcm/balances/seed`
- `GET /mock-hcm/balances`
- `GET /mock-hcm/balances/:employeeId/:locationId`
- `POST /mock-hcm/balances/:employeeId/:locationId/debit`
- `POST /mock-hcm/balances/:employeeId/:locationId/credit`

## Design Notes

- HCM is treated as the source of truth.
- ReadyOn stores a local HCM snapshot plus pending reservations.
- Request creation reserves local days after checking HCM.
- Approval re-checks HCM, debits HCM, then releases the reservation.
- Batch sync refreshes HCM availability while preserving local reservations.
- See `docs/TRD.md` for the full technical requirement document.

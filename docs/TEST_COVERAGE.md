# Test and Coverage Proof

Last verified: June 14, 2026

## Commands

```bash
npm test
npm run test:e2e
npm run test:cov
npm run build
```

## Results

- Unit/service tests: 2 suites passed, 11 tests passed.
- E2E tests: 1 suite passed, 2 tests passed.
- Build: passed.
- Coverage on service/domain logic:
  - Statements: 96%
  - Branches: 78.26%
  - Functions: 100%
  - Lines: 95.83%

Coverage focuses on the application behavior files: services and response mapping. DTOs, entities, and Nest module wiring are intentionally excluded from the coverage percentage because they are declarative framework configuration. REST behavior is covered by the e2e suite.

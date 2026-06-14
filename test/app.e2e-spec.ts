import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

describe('Time-off REST API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_PATH = ':memory:';

    const { AppModule } = await import('../src/app.module');
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('runs the employee request and manager approval flow', async () => {
    // Seed the fake HCM first; ReadyOn treats this as the source-of-truth balance.
    await request(app.getHttpServer())
      .post('/mock-hcm/balances/seed')
      .send({
        balances: [
          {
            employeeId: 'emp-1',
            locationId: 'loc-1',
            availableDays: 10,
          },
        ],
      })
      .expect(201);

    const created = await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employeeId: 'emp-1',
        locationId: 'loc-1',
        days: 2,
        startDate: '2026-07-01',
        endDate: '2026-07-02',
      })
      .expect(201);

    expect(created.body).toMatchObject({
      employeeId: 'emp-1',
      locationId: 'loc-1',
      days: 2,
      status: 'PENDING_MANAGER_APPROVAL',
    });

    // Pending requests reduce ReadyOn availability but have not debited HCM yet.
    await request(app.getHttpServer())
      .get('/balances/emp-1/loc-1')
      .expect(200)
      .expect((response) => {
        expect(response.body.reservedDays).toBe(2);
        expect(response.body.availableDays).toBe(8);
      });

    await request(app.getHttpServer())
      .post(`/time-off/requests/${created.body.id}/approve`)
      .expect(201)
      .expect((response) => {
        expect(response.body.status).toBe('APPROVED');
      });

    // Approval is the point where ReadyOn finally files the debit in HCM.
    await request(app.getHttpServer())
      .get('/mock-hcm/balances/emp-1/loc-1')
      .expect(200)
      .expect((response) => {
        expect(response.body.availableDays).toBe(8);
      });
  });

  it('validates request bodies', async () => {
    await request(app.getHttpServer())
      .post('/time-off/requests')
      .send({
        employeeId: 'emp-1',
        locationId: 'loc-1',
        days: 0,
      })
      .expect(400);
  });
});

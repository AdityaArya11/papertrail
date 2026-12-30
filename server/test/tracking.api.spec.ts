import {
  DEFAULT_REFERENCE_DATE,
  SERVICE_CODES,
  SERVICE_TARGET_WORKING_DAYS,
} from '@papertrail/shared';
import {
  type Order,
  type OrderEvent,
  type Prisma,
  type PrismaClient,
  type ServiceTarget,
} from '@prisma/client';
import request from 'supertest';
import rawOrders from '../prisma/data/sample-orders.json';
import { prepareSeedOrders } from '../prisma/seed-utils';
import { createApp } from '../src/app';
import { GENERIC_TRACKING_NOT_FOUND_MESSAGE } from '../src/tracking/tracking.service';

const FORBIDDEN_CUSTOMER_KEYS = [
  'id',
  'customerName',
  'email',
  'actorName',
  'holdReason',
  'heldFrom',
  'priority',
  'sla',
  'dataQualityIssues',
  'metadata',
  'history',
  'timeline',
  'neededBy',
  'stageSince',
  'allowedActions',
];

describe('Public Tracking API (Express)', () => {
  const serviceTargets: ServiceTarget[] = SERVICE_CODES.map((serviceCode, idx) => ({
    id: `st-${idx + 1}`,
    serviceCode,
    targetWorkingDays: SERVICE_TARGET_WORKING_DAYS[serviceCode],
  }));

  const prepared = prepareSeedOrders(rawOrders, DEFAULT_REFERENCE_DATE);
  let orders: Order[] = [];
  let events: OrderEvent[] = [];

  const resetData = () => {
    orders = prepared.map((item, idx) => ({
      id: `ord-${item.orderData.reference.toLowerCase()}`,
      ...item.orderData,
      createdAt: new Date(`2027-01-10T10:00:0${idx % 10}.000Z`),
      updatedAt: new Date(`2027-01-10T10:00:0${idx % 10}.000Z`),
    }));
    events = [];
  };
  resetData();

  const createOps = () => ({
    order: {
      findMany: async () => orders.map((o) => ({ ...o })),
      findUnique: async (args: { where: { reference?: string } }) => {
        const found = orders.find((o) => o.reference === args.where.reference);
        return found ? { ...found } : null;
      },
      create: async (args: { data: Omit<Order, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const now = new Date();
        const created: Order = {
          id: `ord-new-${orders.length + 1}`,
          ...args.data,
          createdAt: now,
          updatedAt: now,
        };
        orders.push(created);
        return { ...created };
      },
    },
    orderEvent: {
      create: async (args: { data: Omit<OrderEvent, 'id' | 'createdAt'> }) => {
        const created: OrderEvent = {
          id: `evt-new-${events.length + 1}`,
          ...args.data,
          createdAt: new Date(),
        };
        events.push(created);
        return { ...created };
      },
    },
    serviceTarget: {
      findMany: async () => serviceTargets.map((s) => ({ ...s })),
      findUnique: async (args: { where: { serviceCode?: string } }) => {
        const found = serviceTargets.find((s) => s.serviceCode === args.where.serviceCode);
        return found ? { ...found } : null;
      },
    },
  });

  const mockPrisma = {
    ...createOps(),
    $transaction: async <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> => {
      const snapshotOrders = [...orders];
      const snapshotEvents = [...events];
      try {
        return await fn(createOps() as unknown as Prisma.TransactionClient);
      } catch (error) {
        orders = snapshotOrders;
        events = snapshotEvents;
        throw error;
      }
    },
  } as unknown as PrismaClient;

  beforeEach(() => {
    resetData();
  });

  const app = createApp({
    prisma: mockPrisma,
    referenceDate: DEFAULT_REFERENCE_DATE,
    corsOrigin: 'http://localhost:3000',
  });

  it('returns a safe customer tracking DTO for valid reference and email', async () => {
    const res = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1001', email: 'asha.menon@example.com' })
      .expect(200);

    expect(res.body).toMatchObject({
      reference: 'PT-1001',
      service: 'POLICE_CERT',
      serviceName: 'Police Certificate',
      status: 'SUBMITTED',
      statusMessage: 'Your application has been submitted.',
      isOnHold: false,
      receivedOn: '2026-12-24',
      estimatedCompletionDate: '2027-01-07',
    });
    expect(res.body.progress).toHaveLength(5);
    expect(res.body.progress.map((s: { state: string }) => s.state)).toEqual([
      'completed',
      'completed',
      'current',
      'upcoming',
      'upcoming',
    ]);

    for (const forbidden of FORBIDDEN_CUSTOMER_KEYS) {
      expect(res.body).not.toHaveProperty(forbidden);
    }
  });

  it('returns identical generic 404 for wrong email and wrong reference', async () => {
    const wrongEmailRes = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1001', email: 'someone.else@example.com' })
      .expect(404);

    const wrongRefRes = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-9999', email: 'asha.menon@example.com' })
      .expect(404);

    expect(wrongEmailRes.body.message).toBe(GENERIC_TRACKING_NOT_FOUND_MESSAGE);
    expect(wrongRefRes.body.message).toBe(GENERIC_TRACKING_NOT_FOUND_MESSAGE);
  });

  it('normalizes uppercase and trailing whitespace in email (and reference)', async () => {
    const res = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: '  pt-1003  ', email: '  MEI.TANAKA@EXAMPLE.COM   ' })
      .expect(200);

    expect(res.body.reference).toBe('PT-1003');
    expect(res.body.status).toBe('RECEIVED');
    expect(res.body.statusMessage).toBe('We have received your order.');
    expect(res.body.estimatedCompletionDate).toBe('2027-01-12');
  });

  it('hides internal hold reasons for ON_HOLD orders (PT-1004 and PT-1009)', async () => {
    const pt1004 = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1004', email: 'lucas.pereira@example.com' })
      .expect(200);

    expect(pt1004.body.isOnHold).toBe(true);
    expect(pt1004.body.status).toBe('ON_HOLD');
    expect(pt1004.body.statusMessage).toBe(
      'Your order requires additional attention. Please contact our support team.',
    );
    expect(JSON.stringify(pt1004.body)).not.toContain('Passport scan unreadable');
    expect(pt1004.body.progress[0].state).toBe('paused');

    const pt1009 = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1009', email: 'owen.clarke@example.com' })
      .expect(200);

    expect(pt1009.body.isOnHold).toBe(true);
    expect(pt1009.body.progress.map((s: { state: string }) => s.state)).toEqual([
      'completed',
      'paused',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
  });

  it('returns completed status and all 5 stages completed for a delivered order', async () => {
    const res = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1005', email: 'sara.haddad@example.com' })
      .expect(200);

    expect(res.body.status).toBe('DELIVERED');
    expect(res.body.statusMessage).toBe('Your document has been delivered.');
    expect(res.body.isOnHold).toBe(false);
    expect(res.body.progress.every((step: { state: string }) => step.state === 'completed')).toBe(
      true,
    );
  });

  it('validates input fields and rejects invalid or unexpected payloads with 400', async () => {
    await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: '', email: 'asha.menon@example.com' })
      .expect(400);

    await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1001', email: 'not-an-email' })
      .expect(400);

    await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1001', email: 'asha.menon@example.com', extraField: 'hack' })
      .expect(400);
  });

  it('POST /api/tracking/requests creates an order and returns only a customer-safe receipt', async () => {
    const res = await request(app)
      .post('/api/tracking/requests')
      .send({
        customerName: 'Sam Rivera',
        email: '  Sam.Rivera@Example.com  ',
        service: 'APOSTILLE',
        neededBy: '2027-01-25',
      })
      .expect(201);

    expect(res.body).toEqual({
      reference: 'PT-1013',
      service: 'APOSTILLE',
      serviceName: 'Apostille',
      status: 'RECEIVED',
      statusMessage: 'We have received your order.',
      nextStepMessage: 'Our team will review your submitted documents shortly.',
      receivedOn: DEFAULT_REFERENCE_DATE,
      estimatedCompletionDate: '2027-01-20',
      neededBy: '2027-01-25',
    });

    for (const forbidden of [
      'id',
      'customerName',
      'email',
      'actorName',
      'holdReason',
      'heldFrom',
      'priority',
      'sla',
      'metadata',
    ]) {
      expect(res.body).not.toHaveProperty(forbidden);
    }

    expect(events).toHaveLength(1);
    expect(events[0]?.eventType).toBe('ORDER_CREATED');
    expect(events[0]?.actorName).toBe('Customer Portal');

    // Immediately trackable with normalized email
    const lookupRes = await request(app)
      .post('/api/tracking/lookup')
      .send({ reference: 'PT-1013', email: 'sam.rivera@example.com' })
      .expect(200);
    expect(lookupRes.body.reference).toBe('PT-1013');
    expect(lookupRes.body.status).toBe('RECEIVED');
  });

  it('POST /api/tracking/requests rejects invalid input and neededBy before receivedOn', async () => {
    await request(app)
      .post('/api/tracking/requests')
      .send({ customerName: '', email: 'sam@example.com', service: 'APOSTILLE' })
      .expect(400);

    await request(app)
      .post('/api/tracking/requests')
      .send({
        customerName: 'Sam Rivera',
        email: 'sam@example.com',
        service: 'APOSTILLE',
        actorName: 'Spoofed Staff',
      })
      .expect(400);

    await request(app)
      .post('/api/tracking/requests')
      .send({
        customerName: 'Sam Rivera',
        email: 'sam@example.com',
        service: 'APOSTILLE',
        neededBy: '2027-01-01',
      })
      .expect(400);
  });
});

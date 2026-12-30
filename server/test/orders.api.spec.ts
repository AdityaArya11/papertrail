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

class InMemoryPrismaStore {
  orders: Order[] = [];
  events: OrderEvent[] = [];
  serviceTargets: ServiceTarget[] = [];
  failNextEventCreate = false;
  private eventSeq = 1;
  private orderSeq = 1;

  reset(): void {
    this.failNextEventCreate = false;
    this.eventSeq = 1;
    this.orderSeq = 1;

    this.serviceTargets = SERVICE_CODES.map((serviceCode, idx) => ({
      id: `st-${idx + 1}`,
      serviceCode,
      targetWorkingDays: SERVICE_TARGET_WORKING_DAYS[serviceCode],
    }));

    const prepared = prepareSeedOrders(rawOrders, DEFAULT_REFERENCE_DATE);
    const baseTime = new Date('2027-01-10T10:00:00.000Z').getTime();

    this.orders = prepared.map((item, idx) => ({
      id: `ord-${item.orderData.reference.toLowerCase()}`,
      ...item.orderData,
      createdAt: new Date(baseTime + idx * 1000),
      updatedAt: new Date(baseTime + idx * 1000),
    }));

    this.events = prepared.map((item, idx) => ({
      id: `evt-seed-${idx + 1}`,
      orderId: `ord-${item.orderData.reference.toLowerCase()}`,
      eventType: 'ORDER_CREATED',
      fromStage: null,
      toStage: item.orderData.stage,
      reason: null,
      actorName: 'system-seed',
      metadata: item.eventMetadata as Prisma.JsonValue,
      createdAt: new Date(baseTime + idx * 1000),
    }));
  }

  private cloneOrders(): Order[] {
    return this.orders.map((order) => ({
      ...order,
      receivedOn: new Date(order.receivedOn.getTime()),
      stageSince: new Date(order.stageSince.getTime()),
      neededBy: order.neededBy ? new Date(order.neededBy.getTime()) : null,
      createdAt: new Date(order.createdAt.getTime()),
      updatedAt: new Date(order.updatedAt.getTime()),
    }));
  }

  private cloneEvents(): OrderEvent[] {
    return this.events.map((event) => ({
      ...event,
      createdAt: new Date(event.createdAt.getTime()),
    }));
  }

  buildClient(): PrismaClient {
    const createOps = () => ({
      serviceTarget: {
        findMany: async () => this.serviceTargets.map((item) => ({ ...item })),
      },
      order: {
        findMany: async (args?: { where?: Prisma.OrderWhereInput }) => {
          const where = args?.where;
          return this.orders
            .filter((order) => {
              if (!where) return true;
              if (where.stage) {
                if (typeof where.stage === 'string') {
                  if (order.stage !== where.stage) return false;
                } else if ('notIn' in where.stage && Array.isArray(where.stage.notIn)) {
                  if (where.stage.notIn.includes(order.stage)) return false;
                }
              }
              if (where.OR && Array.isArray(where.OR)) {
                const matched = where.OR.some((clause) => {
                  if (
                    'reference' in clause &&
                    clause.reference &&
                    typeof clause.reference === 'object'
                  ) {
                    const needle = String(
                      (clause.reference as { contains?: string }).contains ?? '',
                    );
                    return order.reference.toLowerCase().includes(needle.toLowerCase());
                  }
                  if (
                    'customerName' in clause &&
                    clause.customerName &&
                    typeof clause.customerName === 'object'
                  ) {
                    const needle = String(
                      (clause.customerName as { contains?: string }).contains ?? '',
                    );
                    return order.customerName.toLowerCase().includes(needle.toLowerCase());
                  }
                  return false;
                });
                if (!matched) return false;
              }
              return true;
            })
            .map((order) => ({ ...order }));
        },
        findUnique: async (args: { where: { id: string } }) => {
          const found = this.orders.find((order) => order.id === args.where.id);
          return found ? { ...found } : null;
        },
        create: async (args: { data: Omit<Order, 'id' | 'createdAt' | 'updatedAt'> }) => {
          if (this.orders.some((order) => order.reference === args.data.reference)) {
            const err = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
            throw err;
          }
          const now = new Date(Date.now() + this.orderSeq);
          const created: Order = {
            id: `ord-new-${this.orderSeq++}`,
            ...args.data,
            createdAt: now,
            updatedAt: now,
          };
          this.orders.push(created);
          return { ...created };
        },
        updateMany: async (args: {
          where: {
            id: string;
            stage?: Order['stage'];
            heldFrom?: Order['heldFrom'];
            updatedAt?: Date;
          };
          data: Partial<Order>;
        }) => {
          const index = this.orders.findIndex((order) => {
            if (order.id !== args.where.id) return false;
            if (args.where.stage !== undefined && order.stage !== args.where.stage) return false;
            if (args.where.heldFrom !== undefined && order.heldFrom !== args.where.heldFrom) {
              return false;
            }
            if (
              args.where.updatedAt !== undefined &&
              order.updatedAt.getTime() !== args.where.updatedAt.getTime()
            ) {
              return false;
            }
            return true;
          });

          if (index === -1) return { count: 0 };

          const current = this.orders[index]!;
          this.orders[index] = {
            ...current,
            ...args.data,
          };
          return { count: 1 };
        },
      },
      orderEvent: {
        findMany: async (args: { where: { orderId: string } }) =>
          this.events
            .filter((event) => event.orderId === args.where.orderId)
            .sort(
              (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
            )
            .map((event) => ({ ...event })),
        create: async (args: {
          data: Omit<OrderEvent, 'id' | 'createdAt'> & { metadata?: Prisma.JsonValue };
        }) => {
          if (this.failNextEventCreate) {
            this.failNextEventCreate = false;
            throw new Error('Simulated audit log write failure');
          }
          const created: OrderEvent = {
            id: `evt-new-${this.eventSeq++}`,
            orderId: args.data.orderId,
            eventType: args.data.eventType,
            fromStage: args.data.fromStage ?? null,
            toStage: args.data.toStage ?? null,
            reason: args.data.reason ?? null,
            actorName: args.data.actorName,
            metadata: args.data.metadata ?? null,
            createdAt: new Date(Date.now() + this.eventSeq),
          };
          this.events.push(created);
          return { ...created };
        },
      },
    });

    const ops = createOps();

    return {
      ...ops,
      $transaction: async <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> => {
        const snapshotOrders = this.cloneOrders();
        const snapshotEvents = this.cloneEvents();
        try {
          return await fn(createOps() as unknown as Prisma.TransactionClient);
        } catch (error) {
          this.orders = snapshotOrders;
          this.events = snapshotEvents;
          throw error;
        }
      },
    } as unknown as PrismaClient;
  }
}

describe('Orders API (Express)', () => {
  const store = new InMemoryPrismaStore();
  const app = createApp({
    prisma: store.buildClient(),
    referenceDate: DEFAULT_REFERENCE_DATE,
    corsOrigin: 'http://localhost:3000',
  });

  beforeEach(() => {
    store.reset();
  });

  it('GET /api/orders/summary returns exact KPI counts derived from SLA and stage', async () => {
    const res = await request(app).get('/api/orders/summary').expect(200);

    expect(res.body).toEqual({
      total: 12,
      open: 11,
      late: 4,
      atRisk: 4,
      onHold: 2,
      delivered: 1,
      referenceDate: DEFAULT_REFERENCE_DATE,
    });
  });

  it('GET /api/orders/priorities returns deterministic actionable ranking and respects limit', async () => {
    const res = await request(app).get('/api/orders/priorities?limit=10').expect(200);

    expect(res.body.totalEligible).toBe(9);
    expect(res.body.selectedCount).toBe(9);
    expect(res.body.data.map((item: { reference: string }) => item.reference)).toEqual([
      'PT-1010',
      'PT-1012',
      'PT-1001',
      'PT-1002',
      'PT-1007',
      'PT-1008',
      'PT-1003',
      'PT-1011',
      'PT-1006',
    ]);
    expect(res.body.excludedOnHold).toEqual({
      total: 2,
      lateCount: 1,
      missingReasonReferences: ['PT-1009'],
    });
    expect(res.body.limitations).toMatch(/deadlines/i);

    const limitedRes = await request(app).get('/api/orders/priorities?limit=3').expect(200);
    expect(limitedRes.body.totalEligible).toBe(9);
    expect(limitedRes.body.selectedCount).toBe(3);

    await request(app).get('/api/orders/priorities?limit=0').expect(400);
  });

  it('GET /api/orders supports pagination, filtering, search, and due-date sorting', async () => {
    const allRes = await request(app)
      .get('/api/orders?page=1&pageSize=5&sortBy=dueDate&sortOrder=asc')
      .expect(200);

    expect(allRes.body.meta.total).toBe(12);
    expect(allRes.body.meta.totalPages).toBe(3);
    expect(allRes.body.data).toHaveLength(5);
    expect(allRes.body.data[0].reference).toBe('PT-1005');

    const lateRes = await request(app).get('/api/orders?late=true').expect(200);
    expect(lateRes.body.data.map((item: { reference: string }) => item.reference)).toEqual([
      'PT-1009',
      'PT-1001',
      'PT-1010',
      'PT-1012',
    ]);

    const atRiskRes = await request(app).get('/api/orders?atRisk=true').expect(200);
    expect(atRiskRes.body.data.map((item: { reference: string }) => item.reference)).toEqual([
      'PT-1002',
      'PT-1003',
      'PT-1007',
      'PT-1008',
    ]);

    const searchRes = await request(app).get('/api/orders?search=priya').expect(200);
    expect(searchRes.body.data.map((item: { reference: string }) => item.reference)).toEqual([
      'PT-1007',
      'PT-1008',
    ]);
  });

  it('GET /api/orders rejects invalid query parameter values with 400', async () => {
    await request(app).get('/api/orders?late=maybe').expect(400);
    await request(app).get('/api/orders?stage=INVALID_STAGE').expect(400);
  });

  it('GET /api/orders/:id returns detail with legacy data quality flag and 404 for missing order', async () => {
    const res = await request(app).get('/api/orders/ord-pt-1009').expect(200);
    expect(res.body.reference).toBe('PT-1009');
    expect(res.body.holdReason).toBeNull();
    expect(res.body.dataQualityIssues).toEqual(['MISSING_HOLD_REASON']);
    expect(res.body.history).toHaveLength(1);

    await request(app).get('/api/orders/does-not-exist').expect(404);
  });

  it('POST /api/orders/:id/advance updates stage and appends OrderEvent atomically', async () => {
    const res = await request(app)
      .post('/api/orders/ord-pt-1003/advance')
      .send({ actorName: '  Elena Ross  ' })
      .expect(200);

    expect(res.body.order.stage).toBe('DOCS_CHECKED');
    expect(res.body.event).toMatchObject({
      eventType: 'STAGE_ADVANCED',
      fromStage: 'RECEIVED',
      toStage: 'DOCS_CHECKED',
      actorName: 'Elena Ross',
      reason: null,
    });

    const historyRes = await request(app).get('/api/orders/ord-pt-1003/history').expect(200);
    expect(historyRes.body).toHaveLength(2);
  });

  it('requires actorName and creates no history event on invalid transitions', async () => {
    await request(app)
      .post('/api/orders/ord-pt-1003/advance')
      .send({ actorName: '   ' })
      .expect(400);
    await request(app)
      .post('/api/orders/ord-pt-1005/advance')
      .send({ actorName: 'Elena Ross' })
      .expect(400);
    await request(app)
      .post('/api/orders/ord-pt-1004/advance')
      .send({ actorName: 'Elena Ross' })
      .expect(400);

    expect(store.events.filter((e) => e.orderId === 'ord-pt-1003')).toHaveLength(1);
    expect(store.events.filter((e) => e.orderId === 'ord-pt-1005')).toHaveLength(1);
    expect(store.events.filter((e) => e.orderId === 'ord-pt-1004')).toHaveLength(1);
  });

  it('POST /api/orders/:id/hold and /resume preserve and clear heldFrom/holdReason cleanly', async () => {
    await request(app)
      .post('/api/orders/ord-pt-1002/hold')
      .send({ actorName: 'Ops User', reason: '   ' })
      .expect(400);

    const holdRes = await request(app)
      .post('/api/orders/ord-pt-1002/hold')
      .send({ actorName: 'Ops User', reason: '  Awaiting certified copy  ' })
      .expect(200);

    expect(holdRes.body.order.stage).toBe('ON_HOLD');
    expect(holdRes.body.order.heldFrom).toBe('DOCS_CHECKED');
    expect(holdRes.body.order.holdReason).toBe('Awaiting certified copy');

    const resumeRes = await request(app)
      .post('/api/orders/ord-pt-1002/resume')
      .send({ actorName: 'Ops Manager' })
      .expect(200);

    expect(resumeRes.body.order.stage).toBe('DOCS_CHECKED');
    expect(resumeRes.body.order.heldFrom).toBeNull();
    expect(resumeRes.body.order.holdReason).toBeNull();
  });

  it('prevents concurrent double-advances and returns 409 Conflict', async () => {
    const initial = await request(app).get('/api/orders/ord-pt-1003').expect(200);

    const [first, second] = await Promise.all([
      request(app)
        .post('/api/orders/ord-pt-1003/advance')
        .send({ actorName: 'User A', expectedUpdatedAt: initial.body.updatedAt }),
      request(app)
        .post('/api/orders/ord-pt-1003/advance')
        .send({ actorName: 'User B', expectedUpdatedAt: initial.body.updatedAt }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(
      store.events.filter((e) => e.orderId === 'ord-pt-1003' && e.eventType === 'STAGE_ADVANCED'),
    ).toHaveLength(1);
  });

  it('rolls back order update atomically if recording OrderEvent fails', async () => {
    store.failNextEventCreate = true;

    const errRes = await request(app)
      .post('/api/orders/ord-pt-1003/advance')
      .send({ actorName: 'Elena Ross' })
      .expect(500);

    expect(errRes.body.message).toBe('An unexpected error occurred');
    expect(errRes.body).not.toHaveProperty('stack');
    expect(store.orders.find((o) => o.id === 'ord-pt-1003')?.stage).toBe('RECEIVED');
    expect(store.events.filter((e) => e.orderId === 'ord-pt-1003')).toHaveLength(1);
  });

  it('progresses an order sequentially through all five stages and rejects actions after DELIVERED', async () => {
    const expectedChain = ['DOCS_CHECKED', 'SUBMITTED', 'ISSUED', 'DELIVERED'];
    for (const nextStage of expectedChain) {
      const res = await request(app)
        .post('/api/orders/ord-pt-1003/advance')
        .send({ actorName: 'Workflow Auditor' })
        .expect(200);
      expect(res.body.order.stage).toBe(nextStage);
    }

    await request(app)
      .post('/api/orders/ord-pt-1003/advance')
      .send({ actorName: 'Workflow Auditor' })
      .expect(400);
    await request(app)
      .post('/api/orders/ord-pt-1003/hold')
      .send({ actorName: 'Workflow Auditor', reason: 'Should fail' })
      .expect(400);

    const historyRes = await request(app).get('/api/orders/ord-pt-1003/history').expect(200);
    expect(historyRes.body).toHaveLength(5);
  });

  it('supports combined filters and rejects resuming a non-held order', async () => {
    const combinedAtRisk = await request(app)
      .get('/api/orders?stage=RECEIVED&atRisk=true')
      .expect(200);
    expect(combinedAtRisk.body.data.map((item: { reference: string }) => item.reference)).toEqual([
      'PT-1003',
      'PT-1007',
      'PT-1008',
    ]);

    const emptyCombined = await request(app)
      .get('/api/orders?stage=RECEIVED&late=true')
      .expect(200);
    expect(emptyCombined.body.meta.total).toBe(0);

    await request(app)
      .post('/api/orders/ord-pt-1003/resume')
      .send({ actorName: 'Ops User' })
      .expect(400);
  });

  it('returns 409 when concurrent advance and hold race on the same order snapshot', async () => {
    const initial = await request(app).get('/api/orders/ord-pt-1003').expect(200);

    const [advanceRes, holdRes] = await Promise.all([
      request(app)
        .post('/api/orders/ord-pt-1003/advance')
        .send({ actorName: 'User A', expectedUpdatedAt: initial.body.updatedAt }),
      request(app).post('/api/orders/ord-pt-1003/hold').send({
        actorName: 'User B',
        reason: 'Doc check conflict',
        expectedUpdatedAt: initial.body.updatedAt,
      }),
    ]);

    expect([advanceRes.status, holdRes.status].sort()).toEqual([200, 409]);
  });

  it('POST /api/orders creates a new order with next reference, normalized email, and ORDER_CREATED event', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Maya Lin',
        email: '  Maya.Lin@Example.com ',
        service: 'FINGERPRINT',
        neededBy: '2027-01-18',
        actorName: 'Jordan Lee',
      })
      .expect(201);

    expect(res.body.order.reference).toBe('PT-1013');
    expect(res.body.order.customerName).toBe('Maya Lin');
    expect(res.body.order.email).toBe('maya.lin@example.com');
    expect(res.body.order.stage).toBe('RECEIVED');
    expect(res.body.order.receivedOn).toBe(DEFAULT_REFERENCE_DATE);
    expect(res.body.order.neededBy).toBe('2027-01-18');
    expect(res.body.order.sla.dueDate).toBe('2027-01-14');
    expect(res.body.event.eventType).toBe('ORDER_CREATED');
    expect(res.body.event.toStage).toBe('RECEIVED');
    expect(res.body.event.actorName).toBe('Jordan Lee');
    expect(res.body.event.metadata).toMatchObject({
      source: 'operations-dashboard',
      emailNormalizedFrom: 'Maya.Lin@Example.com',
    });

    const summary = await request(app).get('/api/orders/summary').expect(200);
    expect(summary.body.total).toBe(13);
  });

  it('POST /api/orders rejects neededBy before received date and rolls back on audit failure', async () => {
    await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Maya Lin',
        email: 'maya.lin@example.com',
        service: 'APOSTILLE',
        neededBy: '2027-01-10',
        actorName: 'Jordan Lee',
      })
      .expect(400);

    store.failNextEventCreate = true;
    await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Maya Lin',
        email: 'maya.lin@example.com',
        service: 'APOSTILLE',
      })
      .expect(500);

    expect(store.orders).toHaveLength(12);
    expect(store.events).toHaveLength(12);
  });

  it('POST /api/orders defaults actorName to Operations Intake when omitted', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Alex Kim',
        email: 'alex.kim@example.com',
        service: 'APOSTILLE',
      })
      .expect(201);

    expect(res.body.order.reference).toBe('PT-1013');
    expect(res.body.event.actorName).toBe('Operations Intake');
    expect(res.body.event.metadata).toMatchObject({ source: 'operations-dashboard' });
  });

  it('serves OpenAPI JSON at /api/docs.json', async () => {
    const res = await request(app).get('/api/docs.json').expect(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths).toHaveProperty('/orders/priorities');
    expect(res.body.paths['/orders']).toHaveProperty('post');
    expect(res.body.paths).toHaveProperty('/tracking/lookup');
    expect(res.body.paths).toHaveProperty('/tracking/requests');
  });
});

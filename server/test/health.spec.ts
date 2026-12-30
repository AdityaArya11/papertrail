import { DEFAULT_REFERENCE_DATE } from '@papertrail/shared';
import { type PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app';

describe('Health endpoint', () => {
  const mockQueryRaw = jest.fn();
  const app = createApp({
    prisma: { $queryRaw: mockQueryRaw } as unknown as PrismaClient,
    referenceDate: DEFAULT_REFERENCE_DATE,
    corsOrigin: 'http://localhost:3000',
  });

  beforeEach(() => {
    mockQueryRaw.mockReset();
  });

  it('GET /api/health returns connected status and centralized referenceDate', async () => {
    mockQueryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);

    const response = await request(app).get('/api/health').expect(200);

    expect(response.body).toEqual({
      status: 'ok',
      database: 'connected',
      referenceDate: DEFAULT_REFERENCE_DATE,
    });
  });

  it('GET /api/health returns 503 when database check fails', async () => {
    mockQueryRaw.mockRejectedValueOnce(new Error('Connection refused'));

    const response = await request(app).get('/api/health').expect(503);

    expect(response.body).toMatchObject({
      statusCode: 503,
      message: 'Database connection unavailable',
    });
  });
});

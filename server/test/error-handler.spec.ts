import { Prisma } from '@prisma/client';
import { type Request, type Response } from 'express';
import { errorHandler } from '../src/common/error-handler';

describe('errorHandler', () => {
  function createMockReqRes() {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const req = { originalUrl: '/api/orders', url: '/api/orders' } as unknown as Request;
    const res = { status } as unknown as Response;
    return { req, res, status, json };
  }

  it('maps transient Prisma connectivity errors (P1001) to 503 without leaking hostnames', () => {
    const { req, res, status, json } = createMockReqRes();
    const error = new Prisma.PrismaClientKnownRequestError(
      'Can not reach database server at secret-host.neon.tech:5432',
      { code: 'P1001', clientVersion: '6.19.3' },
    );

    errorHandler(error, req, res, jest.fn());

    expect(status).toHaveBeenCalledWith(503);
    const body = json.mock.calls[0]?.[0] as { message: string; statusCode: number };
    expect(body.statusCode).toBe(503);
    expect(body.message).toBe('Database connection is temporarily unavailable. Please retry.');
    expect(body.message).not.toContain('secret-host.neon.tech');
  });

  it('maps Prisma unique constraint violations (P2002) to 409 Conflict', () => {
    const { req, res, status, json } = createMockReqRes();
    const error = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });

    errorHandler(error, req, res, jest.fn());

    expect(status).toHaveBeenCalledWith(409);
    expect(json.mock.calls[0]?.[0]).toMatchObject({ statusCode: 409, error: 'Conflict' });
  });
});

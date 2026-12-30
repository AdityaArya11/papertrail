import { type HealthResponse } from '@papertrail/shared';
import { type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { ServiceUnavailableError } from '../common/errors';

export function createHealthRouter(prisma: PrismaClient, referenceDate: string): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableError('Database connection unavailable');
    }

    const body: HealthResponse = {
      status: 'ok',
      database: 'connected',
      referenceDate,
    };

    res.status(200).json(body);
  });

  return router;
}

import { createApp } from '../server/dist/app.js';
import { validateEnv } from '../server/dist/config/env.js';
import { createPrismaClient } from '../server/dist/prisma/client.js';

const env = validateEnv(process.env);

// Reuse one Prisma client across requests handled by this function instance.
export default createApp({
  prisma: createPrismaClient(),
  referenceDate: env.REFERENCE_DATE,
  corsOrigin: env.CORS_ORIGIN,
});

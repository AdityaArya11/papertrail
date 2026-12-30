import path from 'node:path';
import dotenv from 'dotenv';
import { createApp } from './app';
import { validateEnv } from './config/env';
import { connectWithRetry, createPrismaClient } from './prisma/client';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function bootstrap(): Promise<void> {
  const env = validateEnv(process.env);
  const prisma = createPrismaClient();

  await connectWithRetry(prisma);
  console.log('[PaperTrail API] Connected to PostgreSQL via Prisma');

  const app = createApp({
    prisma,
    referenceDate: env.REFERENCE_DATE,
    corsOrigin: env.CORS_ORIGIN,
  });

  const server = app.listen(env.API_PORT, () => {
    console.log(
      `[PaperTrail API] Running at http://localhost:${env.API_PORT}/api (docs: /api/docs, referenceDate=${env.REFERENCE_DATE})`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`[PaperTrail API] Received ${signal}, shutting down...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error: unknown) => {
  console.error(
    '[PaperTrail API] Failed to bootstrap:',
    error instanceof Error ? error.stack : String(error),
  );
  process.exit(1);
});

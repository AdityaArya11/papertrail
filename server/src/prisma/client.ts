import { PrismaClient } from '@prisma/client';
import { transientConnectionCode } from './connection-error';

export function createPrismaClient(): PrismaClient {
  return new PrismaClient();
}

export async function connectWithRetry(
  prisma: Pick<PrismaClient, '$connect'>,
  maxAttempts = 3,
  retryDelayMs = 1000,
): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await prisma.$connect();
      return;
    } catch (error) {
      const code = transientConnectionCode(error);
      if (!code || attempt === maxAttempts) {
        throw error;
      }
      console.warn(
        `[Prisma] Transient connection error ${code} (attempt ${attempt}/${maxAttempts}); retrying in ${retryDelayMs}ms...`,
      );
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }
}

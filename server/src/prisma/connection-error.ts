import { Prisma } from '@prisma/client';

const transientCodes = new Set(['P1001', 'P1002', 'P1008', 'P1017']);

export function transientConnectionCode(error: unknown): string | undefined {
  let code: string | undefined;
  if (error instanceof Prisma.PrismaClientInitializationError) {
    code = error.errorCode;
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    code = error.code;
  }
  return code && transientCodes.has(code) ? code : undefined;
}

import { Prisma } from '@prisma/client';
import { connectWithRetry } from '../src/prisma/client';

describe('connectWithRetry', () => {
  const unavailable = new Prisma.PrismaClientInitializationError(
    'Database unavailable',
    Prisma.prismaVersion.client,
    'P1001',
  );

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('connects after a transient failure without retrying immediately', async () => {
    const connect = jest.fn().mockRejectedValueOnce(unavailable).mockResolvedValue(undefined);
    const startup = connectWithRetry({ $connect: connect });
    await jest.advanceTimersByTimeAsync(999);
    expect(connect).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await startup;
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it('surfaces a persistent connection failure after three attempts', async () => {
    const connect = jest.fn().mockRejectedValue(unavailable);
    const failure = expect(connectWithRetry({ $connect: connect })).rejects.toBe(unavailable);
    await jest.advanceTimersByTimeAsync(3000);
    await failure;
    expect(connect).toHaveBeenCalledTimes(3);
  });

  it('fails immediately for invalid credentials', async () => {
    const denied = new Prisma.PrismaClientInitializationError(
      'Authentication failed',
      Prisma.prismaVersion.client,
      'P1000',
    );
    const connect = jest.fn().mockRejectedValue(denied);
    await expect(connectWithRetry({ $connect: connect })).rejects.toBe(denied);
    expect(connect).toHaveBeenCalledTimes(1);
  });
});

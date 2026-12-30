import { DEFAULT_REFERENCE_DATE } from '@papertrail/shared';
import { validateEnv } from '../src/config/env';

describe('validateEnv', () => {
  const baseEnv = {
    DATABASE_URL: 'postgresql://papertrail:papertrail_dev@localhost:5432/papertrail?schema=public',
  };

  it('defaults REFERENCE_DATE to the centralized DEFAULT_REFERENCE_DATE', () => {
    const parsed = validateEnv(baseEnv);
    expect(parsed.REFERENCE_DATE).toBe(DEFAULT_REFERENCE_DATE);
    expect(parsed.API_PORT).toBe(3001);
  });

  it('accepts an explicit valid REFERENCE_DATE', () => {
    const parsed = validateEnv({ ...baseEnv, REFERENCE_DATE: '2027-02-15' });
    expect(parsed.REFERENCE_DATE).toBe('2027-02-15');
  });

  it('rejects invalid calendar dates for REFERENCE_DATE', () => {
    expect(() => validateEnv({ ...baseEnv, REFERENCE_DATE: '2027-02-30' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('rejects missing DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
  });

  it('accepts an optional DIRECT_URL for Prisma migrations', () => {
    const withoutDirect = validateEnv(baseEnv);
    expect(withoutDirect.DIRECT_URL).toBeUndefined();

    const directUrl = 'postgresql://user:pass@ep-direct.neon.tech/neondb?sslmode=require';
    const withDirect = validateEnv({ ...baseEnv, DIRECT_URL: directUrl });
    expect(withDirect.DIRECT_URL).toBe(directUrl);
  });
});

import { DEFAULT_REFERENCE_DATE, referenceDateSchema } from '@papertrail/shared';

function readReferenceDate(): string {
  const raw = import.meta.env.VITE_REFERENCE_DATE?.trim();
  const parsed = referenceDateSchema.safeParse(raw && raw.length > 0 ? raw : undefined);
  return parsed.success ? parsed.data : DEFAULT_REFERENCE_DATE;
}

export const appConfig = {
  apiUrl: import.meta.env.VITE_API_URL?.trim() || 'http://localhost:3001/api',
  referenceDate: readReferenceDate(),
} as const;

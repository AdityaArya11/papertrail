import { z } from 'zod';
import {
  DATA_QUALITY_ISSUES,
  DEFAULT_REFERENCE_DATE,
  ORDER_EVENT_TYPES,
  ORDER_STAGES,
  SERVICE_CODES,
} from './constants';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export const isoDateSchema = z.string().refine(isValidIsoCalendarDate, {
  message: 'Expected a valid calendar date in YYYY-MM-DD format',
});

export const referenceDateSchema = isoDateSchema.default(DEFAULT_REFERENCE_DATE);

export const serviceCodeSchema = z.enum(SERVICE_CODES);
export const orderStageSchema = z.enum(ORDER_STAGES);
export const orderEventTypeSchema = z.enum(ORDER_EVENT_TYPES);
export const dataQualityIssueSchema = z.enum(DATA_QUALITY_ISSUES);

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const normalizedEmailSchema = z
  .string()
  .transform(normalizeEmail)
  .pipe(z.string().email('Invalid email address'));

export const orderReferenceSchema = z
  .string()
  .trim()
  .regex(/^PT-\d{4,}$/, 'Order reference must match PT-XXXX format');

export const rawOrderImportSchema = z
  .object({
    reference: orderReferenceSchema,
    customerName: z.string().min(1),
    email: z.string().min(1),
    service: serviceCodeSchema,
    receivedOn: isoDateSchema,
    stage: orderStageSchema,
    stageSince: isoDateSchema,
    neededBy: isoDateSchema.nullable(),
    heldFrom: orderStageSchema.nullable(),
    holdReason: z.string().nullable(),
  })
  .superRefine((order, ctx) => {
    if (order.stage === 'ON_HOLD') {
      if (!order.heldFrom || order.heldFrom === 'ON_HOLD') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['heldFrom'],
          message: 'ON_HOLD orders must specify a non-ON_HOLD heldFrom stage',
        });
      }
    } else if (order.heldFrom !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['heldFrom'],
        message: 'Only ON_HOLD orders may specify heldFrom',
      });
    }

    if (order.stageSince < order.receivedOn) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['stageSince'],
        message: 'stageSince cannot precede receivedOn',
      });
    }

    if (order.neededBy !== null && order.neededBy < order.receivedOn) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['neededBy'],
        message: 'neededBy cannot precede receivedOn',
      });
    }
  });

export type RawOrderImport = z.infer<typeof rawOrderImportSchema>;

export const serviceTargetSchema = z.object({
  id: z.string(),
  serviceCode: serviceCodeSchema,
  targetWorkingDays: z.number().int().positive(),
});

export type ServiceTargetDto = z.infer<typeof serviceTargetSchema>;

export const orderEventMetadataSchema = z
  .object({
    source: z.string().optional(),
    importedAtReferenceDate: isoDateSchema.optional(),
    emailNormalizedFrom: z.string().optional(),
    dataQualityIssues: z.array(dataQualityIssueSchema).optional(),
  })
  .catchall(z.unknown());

export type OrderEventMetadata = z.infer<typeof orderEventMetadataSchema>;

export const orderDtoSchema = z.object({
  id: z.string(),
  reference: orderReferenceSchema,
  customerName: z.string(),
  email: z.string().email(),
  service: serviceCodeSchema,
  receivedOn: isoDateSchema,
  stage: orderStageSchema,
  stageSince: isoDateSchema,
  neededBy: isoDateSchema.nullable(),
  heldFrom: orderStageSchema.nullable(),
  holdReason: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type OrderDto = z.infer<typeof orderDtoSchema>;

export const orderEventDtoSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  eventType: orderEventTypeSchema,
  fromStage: orderStageSchema.nullable(),
  toStage: orderStageSchema.nullable(),
  reason: z.string().nullable(),
  actorName: z.string(),
  metadata: orderEventMetadataSchema.nullable(),
  createdAt: z.string(),
});

export type OrderEventDto = z.infer<typeof orderEventDtoSchema>;

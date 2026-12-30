import { z } from 'zod';
import { ORDER_SORT_FIELDS, ORDER_STAGES, SERVICE_CODES, SORT_DIRECTIONS } from './constants';
import { isoDateSchema } from './schemas';

/**
 * Shared REST API contract between Express server (`server`)
 * and Vite + React client (`client`).
 *
 * All routes are mounted under the `/api` base prefix.
 */
export const API_BASE_PREFIX = '/api' as const;

export const API_ROUTES = {
  health: '/health',
  docs: '/docs',
  docsJson: '/docs.json',
  orders: '/orders',
  orderSummary: '/orders/summary',
  orderPriorities: '/orders/priorities',
  orderById: (id: string) => `/orders/${encodeURIComponent(id)}`,
  orderAdvance: (id: string) => `/orders/${encodeURIComponent(id)}/advance`,
  orderHold: (id: string) => `/orders/${encodeURIComponent(id)}/hold`,
  orderResume: (id: string) => `/orders/${encodeURIComponent(id)}/resume`,
  orderHistory: (id: string) => `/orders/${encodeURIComponent(id)}/history`,
  trackingLookup: '/tracking/lookup',
  trackingRequest: '/tracking/requests',
} as const;

export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

export interface HealthResponse {
  status: 'ok';
  database: 'connected';
  referenceDate: string;
}

const strictBooleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => (typeof value === 'boolean' ? value : value === 'true'));

export const orderIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Order id is required'),
});
export type OrderIdParam = z.infer<typeof orderIdParamSchema>;

export const orderQuerySchema = z.object({
  stage: z.enum(ORDER_STAGES).optional(),
  late: strictBooleanQuery.optional(),
  atRisk: strictBooleanQuery.optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(ORDER_SORT_FIELDS).default('dueDate'),
  sortOrder: z.enum(SORT_DIRECTIONS).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type OrderQueryRequest = z.input<typeof orderQuerySchema>;
export type ParsedOrderQuery = z.output<typeof orderQuerySchema>;

export const prioritiesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(10),
});
export type PrioritiesQueryRequest = z.input<typeof prioritiesQuerySchema>;
export type ParsedPrioritiesQuery = z.output<typeof prioritiesQuerySchema>;

export const optimisticLockSchema = z
  .object({
    actorName: z.string().trim().min(1, 'actorName is required').max(120),
    expectedStage: z.enum(ORDER_STAGES).optional(),
    expectedUpdatedAt: z
      .string()
      .datetime({ offset: true, message: 'expectedUpdatedAt must be a valid ISO timestamp' })
      .optional(),
  })
  .strict();

export const advanceOrderSchema = optimisticLockSchema;
export type AdvanceOrderRequest = z.infer<typeof advanceOrderSchema>;

export const resumeOrderSchema = optimisticLockSchema;
export type ResumeOrderRequest = z.infer<typeof resumeOrderSchema>;

export const holdOrderSchema = optimisticLockSchema
  .extend({
    reason: z.string().trim().min(1, 'A non-empty hold reason is required').max(500),
  })
  .strict();
export type HoldOrderRequest = z.infer<typeof holdOrderSchema>;

export const trackingLookupSchema = z
  .object({
    reference: z
      .string()
      .transform((value) => value.trim().toUpperCase())
      .pipe(z.string().min(1, 'Order reference is required').max(40)),
    email: z
      .string()
      .transform((value) => value.trim().toLowerCase())
      .pipe(
        z
          .string()
          .min(1, 'Email address is required')
          .email('Please enter a valid email address')
          .max(254),
      ),
  })
  .strict();
export type TrackingLookupRequest = z.input<typeof trackingLookupSchema>;
export type ParsedTrackingLookup = z.output<typeof trackingLookupSchema>;

export const createOrderRequestSchema = z
  .object({
    customerName: z.string().trim().min(1, 'Full name is required').max(120),
    email: z
      .string()
      .transform((value) => value.trim())
      .pipe(
        z
          .string()
          .min(1, 'Email address is required')
          .email('Please enter a valid email address')
          .max(254),
      ),
    service: z.enum(SERVICE_CODES, {
      errorMap: () => ({ message: 'Please select a valid document service' }),
    }),
    neededBy: isoDateSchema.nullable().optional(),
  })
  .strict();
export type CreateOrderRequestInput = z.input<typeof createOrderRequestSchema>;
export type ParsedCreateOrderRequest = z.output<typeof createOrderRequestSchema>;

export const createOrderSchema = createOrderRequestSchema
  .extend({
    actorName: z.string().trim().min(1, 'Operator name is required').max(120).optional(),
  })
  .strict();
export type CreateOrderInput = z.input<typeof createOrderSchema>;
export type ParsedCreateOrder = z.output<typeof createOrderSchema>;

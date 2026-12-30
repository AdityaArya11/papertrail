/**
 * Single centralized default reference date ("today") for the application.
 * Override at runtime via REFERENCE_DATE (API/seed) and NEXT_PUBLIC_REFERENCE_DATE (web).
 */
export const DEFAULT_REFERENCE_DATE = '2027-01-11' as const;

export const SERVICE_CODES = ['POLICE_CERT', 'APOSTILLE', 'FINGERPRINT'] as const;
export type ServiceCode = (typeof SERVICE_CODES)[number];

export const ORDER_STAGES = [
  'RECEIVED',
  'DOCS_CHECKED',
  'SUBMITTED',
  'ISSUED',
  'DELIVERED',
  'ON_HOLD',
] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

export const ACTIVE_ORDER_STAGES = [
  'RECEIVED',
  'DOCS_CHECKED',
  'SUBMITTED',
  'ISSUED',
  'DELIVERED',
] as const;
export type ActiveOrderStage = (typeof ACTIVE_ORDER_STAGES)[number];

export const SLA_STATUSES = ['LATE', 'AT_RISK', 'NORMAL', 'COMPLETED'] as const;
export type SlaStatus = (typeof SLA_STATUSES)[number];

export const PRIORITY_LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'NONE'] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const ORDER_SORT_FIELDS = ['dueDate', 'receivedOn', 'priority', 'reference'] as const;
export type OrderSortField = (typeof ORDER_SORT_FIELDS)[number];

export const SORT_DIRECTIONS = ['asc', 'desc'] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

export const ORDER_EVENT_TYPES = [
  'ORDER_CREATED',
  'STAGE_ADVANCED',
  'ORDER_PUT_ON_HOLD',
  'ORDER_RESUMED',
] as const;
export type OrderEventType = (typeof ORDER_EVENT_TYPES)[number];

export const SERVICE_TARGET_WORKING_DAYS: Record<ServiceCode, number> = {
  POLICE_CERT: 10,
  APOSTILLE: 7,
  FINGERPRINT: 3,
} as const;

export const DATA_QUALITY_ISSUES = ['MISSING_HOLD_REASON'] as const;
export type DataQualityIssue = (typeof DATA_QUALITY_ISSUES)[number];

export const AT_RISK_WINDOW_WORKING_DAYS = 2 as const;

export const CUSTOMER_SERVICE_NAMES: Record<ServiceCode, string> = {
  POLICE_CERT: 'Police Certificate',
  APOSTILLE: 'Apostille',
  FINGERPRINT: 'Fingerprinting',
} as const;

export const CUSTOMER_STATUS_MESSAGES: Record<OrderStage, string> = {
  RECEIVED: 'We have received your order.',
  DOCS_CHECKED: 'Your documents have been checked.',
  SUBMITTED: 'Your application has been submitted.',
  ISSUED: 'Your document has been issued.',
  DELIVERED: 'Your document has been delivered.',
  ON_HOLD: 'Your order requires additional attention. Please contact our support team.',
} as const;

export const CUSTOMER_NEXT_STEP_MESSAGES: Record<OrderStage, string> = {
  RECEIVED: 'Our team will review your submitted documents shortly.',
  DOCS_CHECKED: 'We are preparing your application for submission to the issuing authority.',
  SUBMITTED:
    'Your application is being processed by the issuing authority. We will notify you once it is issued.',
  ISSUED: 'Your document is ready and is being prepared for delivery.',
  DELIVERED: 'Your order is complete. Thank you for choosing PaperTrail.',
  ON_HOLD:
    'Please contact our support team and quote your order reference so we can assist you promptly.',
} as const;

export const CUSTOMER_STAGE_LABELS: Record<ActiveOrderStage, string> = {
  RECEIVED: 'Received',
  DOCS_CHECKED: 'Documents Checked',
  SUBMITTED: 'Submitted',
  ISSUED: 'Issued',
  DELIVERED: 'Delivered',
} as const;

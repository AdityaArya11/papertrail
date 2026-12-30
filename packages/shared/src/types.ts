import {
  type ActiveOrderStage,
  type DataQualityIssue,
  type OrderEventType,
  type OrderSortField,
  type OrderStage,
  type PriorityLevel,
  type ServiceCode,
  type SlaStatus,
  type SortDirection,
} from './constants';
import { type OrderEventDto } from './schemas';

export interface SlaInfo {
  status: SlaStatus;
  dueDate: string;
  referenceDate: string;
  workingDaysRemaining: number;
  workingDaysInStage: number;
  isLate: boolean;
  isAtRisk: boolean;
  isNeededByTighter: boolean;
}

export interface PriorityInfo {
  level: PriorityLevel;
  score: number;
}

export interface AllowedOrderActions {
  canAdvance: boolean;
  nextStage: ActiveOrderStage | null;
  canHold: boolean;
  canResume: boolean;
}

export interface EnrichedOrderDto {
  id: string;
  reference: string;
  customerName: string;
  email: string;
  service: ServiceCode;
  targetWorkingDays: number;
  receivedOn: string;
  stage: OrderStage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: OrderStage | null;
  holdReason: string | null;
  sla: SlaInfo;
  priority: PriorityInfo;
  dataQualityIssues: DataQualityIssue[];
  allowedActions: AllowedOrderActions;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEntryDto {
  id: string;
  eventType: OrderEventType;
  fromStage: OrderStage | null;
  toStage: OrderStage | null;
  reason: string | null;
  actorName: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface OrderDetailDto extends EnrichedOrderDto {
  history: OrderEventDto[];
  timeline: TimelineEntryDto[];
}

export interface OrderTransitionResponseDto {
  order: EnrichedOrderDto;
  event: OrderEventDto;
}

export interface OrdersSummaryDto {
  total: number;
  open: number;
  late: number;
  atRisk: number;
  onHold: number;
  delivered: number;
  referenceDate: string;
}

export interface PriorityRecommendationDto {
  rank: number;
  orderId: string;
  reference: string;
  customerName: string;
  service: ServiceCode;
  stage: OrderStage;
  receivedOn: string;
  stageSince: string;
  workingDaysInStage: number;
  neededBy: string | null;
  dueDate: string;
  effectiveDueDate: string;
  isActionableInternally: boolean;
  slaStatus: SlaStatus;
  workingDaysRemaining: number;
  isNeededByTighter: boolean;
  reason: string;
}

export interface ExcludedOnHoldSummaryDto {
  total: number;
  lateCount: number;
  missingReasonReferences: string[];
}

export interface PrioritiesResponseDto {
  referenceDate: string;
  totalEligible: number;
  selectedCount: number;
  limit: number;
  rulesSummary: string;
  limitations: string;
  excludedOnHold: ExcludedOnHoldSummaryDto;
  data: PriorityRecommendationDto[];
}

export type CustomerProgressStepState = 'completed' | 'current' | 'upcoming' | 'paused';

export interface CustomerProgressStepDto {
  stage: ActiveOrderStage;
  label: string;
  state: CustomerProgressStepState;
}

/**
 * Intentionally minimal, customer-safe tracking projection.
 * Never add staff/actor names, internal hold reasons, priority scores,
 * customer PII, or raw audit metadata to this DTO.
 */
export interface CustomerTrackingResponseDto {
  reference: string;
  service: ServiceCode;
  serviceName: string;
  status: OrderStage;
  statusMessage: string;
  nextStepMessage: string;
  isOnHold: boolean;
  receivedOn: string;
  estimatedCompletionDate: string;
  progress: CustomerProgressStepDto[];
}

/**
 * Intentionally minimal, customer-safe confirmation returned after submitting
 * a document order request via the public portal.
 */
export interface CustomerOrderRequestReceiptDto {
  reference: string;
  service: ServiceCode;
  serviceName: string;
  status: OrderStage;
  statusMessage: string;
  nextStepMessage: string;
  receivedOn: string;
  estimatedCompletionDate: string;
  neededBy: string | null;
}

export interface PaginatedOrdersResponseDto {
  data: EnrichedOrderDto[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    referenceDate: string;
    sortBy: OrderSortField;
    sortOrder: SortDirection;
    filters: {
      stage: OrderStage | null;
      late: boolean | null;
      atRisk: boolean | null;
      search: string | null;
    };
  };
}

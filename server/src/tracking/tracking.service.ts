import { createHash, timingSafeEqual } from 'node:crypto';
import { type Order, type PrismaClient } from '@prisma/client';
import {
  ACTIVE_ORDER_STAGES,
  CUSTOMER_NEXT_STEP_MESSAGES,
  CUSTOMER_SERVICE_NAMES,
  CUSTOMER_STAGE_LABELS,
  CUSTOMER_STATUS_MESSAGES,
  type CustomerOrderRequestReceiptDto,
  type CustomerProgressStepDto,
  type CustomerProgressStepState,
  type CustomerTrackingResponseDto,
  type DataQualityIssue,
  type EnrichedOrderDto,
  type OrderEventDto,
  type OrderStage,
  type TimelineEntryDto,
  normalizeEmail,
} from '@papertrail/shared';
import { InternalServerError, NotFoundError } from '../common/errors';
import { type PrioritizationService } from '../prioritization/prioritization.service';
import { type SlaService } from '../sla/sla.service';
import { type WorkflowService } from '../workflow/workflow.service';

export const GENERIC_TRACKING_NOT_FOUND_MESSAGE =
  'We could not find an order matching that reference and email address.';

function safeStringEqual(left: string, right: string): boolean {
  const leftDigest = createHash('sha256').update(left).digest();
  const rightDigest = createHash('sha256').update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

export class TrackingService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly slaService: SlaService,
    private readonly prioritizationService: PrioritizationService,
    private readonly workflowService: WorkflowService,
  ) {}

  enrichOrder(order: Order, targetWorkingDays: number, referenceDate?: string): EnrichedOrderDto {
    const receivedOn = this.slaService.formatUtcDate(order.receivedOn);
    const stageSince = this.slaService.formatUtcDate(order.stageSince);
    const neededBy = order.neededBy ? this.slaService.formatUtcDate(order.neededBy) : null;

    const sla = this.slaService.classifyOrder({
      receivedOn,
      stageSince,
      neededBy,
      stage: order.stage,
      targetWorkingDays,
      referenceDate,
    });

    const dataQualityIssues: DataQualityIssue[] = [];
    if (
      order.stage === 'ON_HOLD' &&
      (order.holdReason === null || order.holdReason.trim() === '')
    ) {
      dataQualityIssues.push('MISSING_HOLD_REASON');
    }

    const priority = this.prioritizationService.calculatePriority({
      stage: order.stage,
      sla,
      dataQualityIssues,
    });

    const allowedActions = this.workflowService.getAllowedActions(order.stage);

    return {
      id: order.id,
      reference: order.reference,
      customerName: order.customerName,
      email: order.email,
      service: order.service,
      targetWorkingDays,
      receivedOn,
      stage: order.stage,
      stageSince,
      neededBy,
      heldFrom: order.heldFrom,
      holdReason: order.holdReason,
      sla,
      priority,
      dataQualityIssues,
      allowedActions,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    };
  }

  buildTimeline(history: OrderEventDto[]): TimelineEntryDto[] {
    return history.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      fromStage: event.fromStage,
      toStage: event.toStage,
      reason: event.reason,
      actorName: event.actorName,
      metadata: event.metadata ? { ...event.metadata } : null,
      createdAt: event.createdAt,
    }));
  }

  private buildCustomerProgress(
    stage: OrderStage,
    heldFrom: OrderStage | null,
  ): CustomerProgressStepDto[] {
    if (stage === 'DELIVERED') {
      return ACTIVE_ORDER_STAGES.map((step) => ({
        stage: step,
        label: CUSTOMER_STAGE_LABELS[step],
        state: 'completed',
      }));
    }

    if (stage === 'ON_HOLD') {
      const pausedIndex =
        heldFrom && heldFrom !== 'ON_HOLD' ? ACTIVE_ORDER_STAGES.indexOf(heldFrom) : -1;

      return ACTIVE_ORDER_STAGES.map((step, index) => {
        let state: CustomerProgressStepState = 'upcoming';
        if (pausedIndex !== -1) {
          if (index < pausedIndex) state = 'completed';
          else if (index === pausedIndex) state = 'paused';
        }
        return {
          stage: step,
          label: CUSTOMER_STAGE_LABELS[step],
          state,
        };
      });
    }

    const currentIndex = ACTIVE_ORDER_STAGES.indexOf(stage);
    return ACTIVE_ORDER_STAGES.map((step, index) => {
      let state: CustomerProgressStepState = 'upcoming';
      if (index < currentIndex) state = 'completed';
      else if (index === currentIndex) state = 'current';
      return {
        stage: step,
        label: CUSTOMER_STAGE_LABELS[step],
        state,
      };
    });
  }

  toCustomerOrderReceipt(order: EnrichedOrderDto): CustomerOrderRequestReceiptDto {
    // Explicit allowlist projection: never leak internal IDs, actor names, or metadata.
    return {
      reference: order.reference,
      service: order.service,
      serviceName: CUSTOMER_SERVICE_NAMES[order.service],
      status: order.stage,
      statusMessage: CUSTOMER_STATUS_MESSAGES[order.stage],
      nextStepMessage: CUSTOMER_NEXT_STEP_MESSAGES[order.stage],
      receivedOn: order.receivedOn,
      estimatedCompletionDate: order.sla.dueDate,
      neededBy: order.neededBy,
    };
  }

  async lookupOrderForCustomer(
    rawReference: string,
    rawEmail: string,
  ): Promise<CustomerTrackingResponseDto> {
    const normalizedReference = rawReference.trim().toUpperCase();
    const normalizedEmail = normalizeEmail(rawEmail);

    const order = await this.prisma.order.findUnique({
      where: { reference: normalizedReference },
      select: {
        reference: true,
        email: true,
        service: true,
        receivedOn: true,
        stage: true,
        heldFrom: true,
      },
    });

    if (!order || !safeStringEqual(normalizeEmail(order.email), normalizedEmail)) {
      throw new NotFoundError(GENERIC_TRACKING_NOT_FOUND_MESSAGE);
    }

    const serviceTarget = await this.prisma.serviceTarget.findUnique({
      where: { serviceCode: order.service },
      select: { targetWorkingDays: true },
    });

    if (!serviceTarget) {
      throw new InternalServerError('Service target configuration is unavailable.');
    }

    const receivedOn = this.slaService.formatUtcDate(order.receivedOn);
    const estimatedCompletionDate = this.slaService.calculateDueDate(
      receivedOn,
      serviceTarget.targetWorkingDays,
    );

    // Explicit allowlist projection: never include internal IDs, customer PII,
    // actor/staff names, holdReason, priority scores, or raw audit metadata.
    return {
      reference: order.reference,
      service: order.service,
      serviceName: CUSTOMER_SERVICE_NAMES[order.service],
      status: order.stage,
      statusMessage: CUSTOMER_STATUS_MESSAGES[order.stage],
      nextStepMessage: CUSTOMER_NEXT_STEP_MESSAGES[order.stage],
      isOnHold: order.stage === 'ON_HOLD',
      receivedOn,
      estimatedCompletionDate,
      progress: this.buildCustomerProgress(order.stage, order.heldFrom),
    };
  }
}

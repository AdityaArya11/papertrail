import {
  AT_RISK_WINDOW_WORKING_DAYS,
  type DataQualityIssue,
  type EnrichedOrderDto,
  type ExcludedOnHoldSummaryDto,
  type OrderStage,
  type PrioritiesResponseDto,
  type PriorityInfo,
  type PriorityLevel,
  type PriorityRecommendationDto,
  type SlaInfo,
  type SlaStatus,
} from '@papertrail/shared';

export interface PrioritizeOrderInput {
  stage: OrderStage;
  sla: SlaInfo;
  dataQualityIssues: DataQualityIssue[];
}

export const PRIORITIZATION_RULES_SUMMARY =
  'Excludes Delivered and On-Hold orders (holds are summarized separately so late or incomplete holds stay visible). Ranks Late first, then At Risk, then Normal. Within each tier, internally actionable stages (Issued, Docs Checked, Received) come before externally waiting Submitted orders, then sorted deterministically by effective deadline min(SLA due date, customer needed-by date), needed-by presence, stage readiness, oldest received date, and order reference.';

export const PRIORITIZATION_LIMITATIONS =
  'This recommendation engine uses order deadlines and stage readiness only. It does not know estimated work duration per order or exact external authority turnaround times, so a Submitted order may still need manual follow-up even when ranked lower.';

const SLA_TIER_RANK: Record<SlaStatus, number> = {
  LATE: 0,
  AT_RISK: 1,
  NORMAL: 2,
  COMPLETED: 3,
};

const STAGE_READINESS_RANK: Record<OrderStage, number> = {
  ISSUED: 0,
  DOCS_CHECKED: 1,
  RECEIVED: 2,
  SUBMITTED: 3,
  ON_HOLD: 4,
  DELIVERED: 5,
};

export class PrioritizationService {
  private getEffectiveDueDate(order: EnrichedOrderDto): string {
    if (order.neededBy && order.neededBy < order.sla.dueDate) {
      return order.neededBy;
    }
    return order.sla.dueDate;
  }

  private isActionableInternally(stage: OrderStage): boolean {
    return stage === 'ISSUED' || stage === 'DOCS_CHECKED' || stage === 'RECEIVED';
  }

  calculatePriority(input: PrioritizeOrderInput): PriorityInfo {
    if (input.stage === 'DELIVERED' || input.sla.status === 'COMPLETED') {
      return { level: 'NONE', score: 0 };
    }

    let score = 100;
    if (input.sla.status === 'LATE') {
      const overdueDays = Math.max(1, Math.abs(input.sla.workingDaysRemaining));
      score = 300 + overdueDays * 15;
    } else if (input.sla.status === 'AT_RISK') {
      const proximity = Math.max(0, AT_RISK_WINDOW_WORKING_DAYS - input.sla.workingDaysRemaining);
      score = 200 + proximity * 15;
    }

    if (input.stage === 'ON_HOLD') {
      score += 25;
    }
    if (input.dataQualityIssues.includes('MISSING_HOLD_REASON')) {
      score += 10;
    }
    if (input.sla.isNeededByTighter) {
      score += 20;
    }

    let level: PriorityLevel;
    if (input.sla.status === 'LATE') {
      level = 'CRITICAL';
    } else if (input.sla.status === 'AT_RISK' || input.stage === 'ON_HOLD') {
      level = 'HIGH';
    } else if (input.sla.isNeededByTighter) {
      level = 'MEDIUM';
    } else {
      level = 'LOW';
    }

    return { level, score };
  }

  private compareEligibleOrders(a: EnrichedOrderDto, b: EnrichedOrderDto): number {
    // 1. Strict SLA urgency tier (LATE -> AT_RISK -> NORMAL)
    const tierDiff = SLA_TIER_RANK[a.sla.status] - SLA_TIER_RANK[b.sla.status];
    if (tierDiff !== 0) return tierDiff;

    // 2. Internally actionable stages ahead of externally waiting SUBMITTED orders
    const aInternal = this.isActionableInternally(a.stage) ? 0 : 1;
    const bInternal = this.isActionableInternally(b.stage) ? 0 : 1;
    if (aInternal !== bInternal) return aInternal - bInternal;

    // 3. Effective deadline: min(SLA due date, customer needed-by date)
    const effectiveDiff = this.getEffectiveDueDate(a).localeCompare(this.getEffectiveDueDate(b));
    if (effectiveDiff !== 0) return effectiveDiff;

    // 4. Hard customer needed-by date breaks effective-deadline ties (present first, earliest first)
    if (a.neededBy !== b.neededBy) {
      if (a.neededBy !== null && b.neededBy !== null) {
        const neededDiff = a.neededBy.localeCompare(b.neededBy);
        if (neededDiff !== 0) return neededDiff;
      } else {
        return a.neededBy !== null ? -1 : 1;
      }
    }

    // 5. Stage readiness (ISSUED -> DOCS_CHECKED -> RECEIVED -> SUBMITTED)
    const stageDiff = STAGE_READINESS_RANK[a.stage] - STAGE_READINESS_RANK[b.stage];
    if (stageDiff !== 0) return stageDiff;

    // 6. Oldest received order first
    const receivedDiff = a.receivedOn.localeCompare(b.receivedOn);
    if (receivedDiff !== 0) return receivedDiff;

    // 7. Deterministic order reference tie-breaker
    return a.reference.localeCompare(b.reference);
  }

  private buildReason(order: EnrichedOrderDto): string {
    const { status, dueDate, workingDaysRemaining, isNeededByTighter } = order.sla;
    const parts: string[] = [];

    if (status === 'LATE') {
      const overdue = Math.max(1, Math.abs(workingDaysRemaining));
      parts.push(
        `Late — ${overdue} working ${overdue === 1 ? 'day' : 'days'} past SLA due date (${dueDate}).`,
      );
    } else if (status === 'AT_RISK') {
      if (workingDaysRemaining === 0) {
        parts.push(`At risk — SLA due today (${dueDate}).`);
      } else {
        parts.push(
          `At risk — due in ${workingDaysRemaining} working ${workingDaysRemaining === 1 ? 'day' : 'days'} (${dueDate}).`,
        );
      }
    } else {
      parts.push(
        `Normal — due in ${workingDaysRemaining} working ${workingDaysRemaining === 1 ? 'day' : 'days'} (${dueDate}).`,
      );
    }

    if (order.neededBy) {
      parts.push(
        isNeededByTighter
          ? `Customer needed by ${order.neededBy} (earlier than SLA target — drives effective deadline).`
          : `Customer needed by ${order.neededBy}.`,
      );
    }

    if (!this.isActionableInternally(order.stage)) {
      parts.push('Waiting on external authority (follow up).');
    }

    return parts.join(' ');
  }

  private summarizeExcludedOnHold(orders: EnrichedOrderDto[]): ExcludedOnHoldSummaryDto {
    const onHoldOrders = orders.filter((order) => order.stage === 'ON_HOLD');
    return {
      total: onHoldOrders.length,
      lateCount: onHoldOrders.filter((order) => order.sla.isLate).length,
      missingReasonReferences: onHoldOrders
        .filter((order) => order.dataQualityIssues.includes('MISSING_HOLD_REASON'))
        .map((order) => order.reference)
        .sort((a, b) => a.localeCompare(b)),
    };
  }

  buildRecommendations(
    orders: EnrichedOrderDto[],
    limit: number,
    referenceDate: string,
  ): PrioritiesResponseDto {
    const eligible = orders.filter(
      (order) => order.stage !== 'DELIVERED' && order.stage !== 'ON_HOLD',
    );
    const excludedOnHold = this.summarizeExcludedOnHold(orders);

    const sorted = [...eligible].sort((a, b) => this.compareEligibleOrders(a, b));
    const selected = sorted.slice(0, limit);

    const data: PriorityRecommendationDto[] = selected.map((order, index) => ({
      rank: index + 1,
      orderId: order.id,
      reference: order.reference,
      customerName: order.customerName,
      service: order.service,
      stage: order.stage,
      receivedOn: order.receivedOn,
      stageSince: order.stageSince,
      workingDaysInStage: order.sla.workingDaysInStage,
      neededBy: order.neededBy,
      dueDate: order.sla.dueDate,
      effectiveDueDate: this.getEffectiveDueDate(order),
      isActionableInternally: this.isActionableInternally(order.stage),
      slaStatus: order.sla.status,
      workingDaysRemaining: order.sla.workingDaysRemaining,
      isNeededByTighter: order.sla.isNeededByTighter,
      reason: this.buildReason(order),
    }));

    return {
      referenceDate,
      totalEligible: eligible.length,
      selectedCount: data.length,
      limit,
      rulesSummary: PRIORITIZATION_RULES_SUMMARY,
      limitations: PRIORITIZATION_LIMITATIONS,
      excludedOnHold,
      data,
    };
  }
}

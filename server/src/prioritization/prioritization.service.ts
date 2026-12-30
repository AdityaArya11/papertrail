import {
  AT_RISK_WINDOW_WORKING_DAYS,
  type DataQualityIssue,
  type EnrichedOrderDto,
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
  'Excludes Delivered and On-Hold orders. Ranks Late first, then At Risk, then Normal. Within each tier, orders sort deterministically by earliest SLA due date, earliest customer needed-by date (orders with a date first), oldest received date, and order reference.';

export const PRIORITIZATION_LIMITATIONS =
  'This recommendation engine prioritizes SLA urgency only. It does not account for estimated work duration or external dependency readiness (such as issuing-authority turnaround times), so it cannot confirm whether a recommended order can be progressed immediately.';

const SLA_TIER_RANK: Record<SlaStatus, number> = {
  LATE: 0,
  AT_RISK: 1,
  NORMAL: 2,
  COMPLETED: 3,
};

export class PrioritizationService {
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
    const tierDiff = SLA_TIER_RANK[a.sla.status] - SLA_TIER_RANK[b.sla.status];
    if (tierDiff !== 0) return tierDiff;

    const dueDiff = a.sla.dueDate.localeCompare(b.sla.dueDate);
    if (dueDiff !== 0) return dueDiff;

    if (a.neededBy !== b.neededBy) {
      if (a.neededBy !== null && b.neededBy !== null) {
        const neededDiff = a.neededBy.localeCompare(b.neededBy);
        if (neededDiff !== 0) return neededDiff;
      } else {
        return a.neededBy !== null ? -1 : 1;
      }
    }

    const receivedDiff = a.receivedOn.localeCompare(b.receivedOn);
    if (receivedDiff !== 0) return receivedDiff;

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
          ? `Customer needed by ${order.neededBy} (earlier than SLA target).`
          : `Customer needed by ${order.neededBy}.`,
      );
    }

    return parts.join(' ');
  }

  buildRecommendations(
    orders: EnrichedOrderDto[],
    limit: number,
    referenceDate: string,
  ): PrioritiesResponseDto {
    const eligible = orders.filter(
      (order) => order.stage !== 'DELIVERED' && order.stage !== 'ON_HOLD',
    );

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
      neededBy: order.neededBy,
      dueDate: order.sla.dueDate,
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
      data,
    };
  }
}

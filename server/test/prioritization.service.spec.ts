import { type EnrichedOrderDto, type OrderStage, type SlaStatus } from '@papertrail/shared';
import { PrioritizationService } from '../src/prioritization/prioritization.service';

function makeOrder(overrides: {
  id: string;
  reference: string;
  stage: OrderStage;
  slaStatus: SlaStatus;
  dueDate: string;
  workingDaysRemaining: number;
  neededBy?: string | null;
  receivedOn?: string;
}): EnrichedOrderDto {
  return {
    id: overrides.id,
    reference: overrides.reference,
    customerName: `Customer ${overrides.reference}`,
    email: `${overrides.reference.toLowerCase()}@example.com`,
    service: 'POLICE_CERT',
    targetWorkingDays: 10,
    receivedOn: overrides.receivedOn ?? '2027-01-01',
    stage: overrides.stage,
    stageSince: overrides.receivedOn ?? '2027-01-01',
    neededBy: overrides.neededBy ?? null,
    heldFrom: overrides.stage === 'ON_HOLD' ? 'RECEIVED' : null,
    holdReason: overrides.stage === 'ON_HOLD' ? 'Awaiting scan' : null,
    sla: {
      status: overrides.slaStatus,
      dueDate: overrides.dueDate,
      referenceDate: '2027-01-11',
      workingDaysRemaining: overrides.workingDaysRemaining,
      workingDaysInStage: 1,
      isLate: overrides.slaStatus === 'LATE',
      isAtRisk: overrides.slaStatus === 'AT_RISK',
      isNeededByTighter:
        overrides.neededBy !== undefined &&
        overrides.neededBy !== null &&
        overrides.neededBy < overrides.dueDate,
    },
    priority: { level: 'LOW', score: 100 },
    dataQualityIssues: [],
    allowedActions: {
      canAdvance: true,
      nextStage: 'DOCS_CHECKED',
      canHold: true,
      canResume: false,
    },
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
  };
}

describe('PrioritizationService.buildRecommendations', () => {
  const service = new PrioritizationService();

  it('excludes DELIVERED and ON_HOLD orders', () => {
    const orders = [
      makeOrder({
        id: '1',
        reference: 'PT-2001',
        stage: 'DELIVERED',
        slaStatus: 'COMPLETED',
        dueDate: '2026-12-20',
        workingDaysRemaining: -10,
      }),
      makeOrder({
        id: '2',
        reference: 'PT-2002',
        stage: 'ON_HOLD',
        slaStatus: 'LATE',
        dueDate: '2027-01-02',
        workingDaysRemaining: -6,
      }),
      makeOrder({
        id: '3',
        reference: 'PT-2003',
        stage: 'RECEIVED',
        slaStatus: 'NORMAL',
        dueDate: '2027-01-20',
        workingDaysRemaining: 7,
      }),
    ];

    const result = service.buildRecommendations(orders, 10, '2027-01-11');
    expect(result.totalEligible).toBe(1);
    expect(result.selectedCount).toBe(1);
    expect(result.data.map((item) => item.reference)).toEqual(['PT-2003']);
    expect(result.excludedOnHold).toEqual({
      total: 1,
      lateCount: 1,
      missingReasonReferences: [],
    });
  });

  it('tracks ON_HOLD orders missing a hold reason in excludedOnHold', () => {
    const legacyHold = makeOrder({
      id: 'hold-1',
      reference: 'PT-1009',
      stage: 'ON_HOLD',
      slaStatus: 'LATE',
      dueDate: '2027-01-06',
      workingDaysRemaining: -3,
    });
    legacyHold.holdReason = null;
    legacyHold.dataQualityIssues = ['MISSING_HOLD_REASON'];

    const result = service.buildRecommendations([legacyHold], 10, '2027-01-11');
    expect(result.totalEligible).toBe(0);
    expect(result.excludedOnHold).toEqual({
      total: 1,
      lateCount: 1,
      missingReasonReferences: ['PT-1009'],
    });
  });

  it('ranks internally actionable stages ahead of externally waiting SUBMITTED orders within the same tier', () => {
    const orders = [
      makeOrder({
        id: '1',
        reference: 'PT-6001',
        stage: 'SUBMITTED',
        slaStatus: 'LATE',
        dueDate: '2027-01-04',
        workingDaysRemaining: -5,
      }),
      makeOrder({
        id: '2',
        reference: 'PT-6002',
        stage: 'ISSUED',
        slaStatus: 'LATE',
        dueDate: '2027-01-08',
        workingDaysRemaining: -1,
      }),
      makeOrder({
        id: '3',
        reference: 'PT-6003',
        stage: 'DOCS_CHECKED',
        slaStatus: 'LATE',
        dueDate: '2027-01-08',
        workingDaysRemaining: -1,
      }),
    ];

    const result = service.buildRecommendations(orders, 10, '2027-01-11');
    expect(result.data.map((item) => item.reference)).toEqual(['PT-6002', 'PT-6003', 'PT-6001']);
    expect(result.data[0]?.isActionableInternally).toBe(true);
    expect(result.data[2]?.isActionableInternally).toBe(false);
    expect(result.data[2]?.reason).toContain('external authority');
  });

  it('uses effectiveDue = min(dueDate, neededBy) so tighter customer deadlines move up within a tier', () => {
    const orders = [
      makeOrder({
        id: '1',
        reference: 'PT-7001',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-12',
        workingDaysRemaining: 1,
        neededBy: null,
      }),
      makeOrder({
        id: '2',
        reference: 'PT-7002',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-13',
        workingDaysRemaining: 2,
        neededBy: '2027-01-12',
      }),
    ];

    const result = service.buildRecommendations(orders, 10, '2027-01-11');
    expect(result.data.map((item) => item.reference)).toEqual(['PT-7002', 'PT-7001']);
    expect(result.data[0]?.effectiveDueDate).toBe('2027-01-12');
    expect(result.data[0]?.reason).toContain('effective deadline');
  });

  it('ranks late orders before at-risk orders, and at-risk orders before normal orders', () => {
    const orders = [
      makeOrder({
        id: '1',
        reference: 'PT-3001',
        stage: 'RECEIVED',
        slaStatus: 'NORMAL',
        dueDate: '2027-01-15',
        workingDaysRemaining: 4,
      }),
      makeOrder({
        id: '2',
        reference: 'PT-3002',
        stage: 'DOCS_CHECKED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-12',
        workingDaysRemaining: 1,
      }),
      makeOrder({
        id: '3',
        reference: 'PT-3003',
        stage: 'SUBMITTED',
        slaStatus: 'LATE',
        dueDate: '2027-01-08',
        workingDaysRemaining: -1,
      }),
    ];

    const result = service.buildRecommendations(orders, 10, '2027-01-11');
    expect(result.data.map((item) => item.reference)).toEqual(['PT-3003', 'PT-3002', 'PT-3001']);
    expect(result.data.map((item) => item.rank)).toEqual([1, 2, 3]);
    expect(result.data[0]?.reason).toContain('Late');
    expect(result.data[1]?.reason).toContain('At risk');
    expect(result.data[2]?.reason).toContain('Normal');
  });

  it('sorts equal-priority orders deterministically by dueDate, neededBy, receivedOn, and reference', () => {
    const orders = [
      // Same tier & dueDate, no neededBy
      makeOrder({
        id: 'a',
        reference: 'PT-4005',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-12',
        workingDaysRemaining: 1,
        neededBy: null,
        receivedOn: '2027-01-04',
      }),
      // Same tier & dueDate, neededBy later
      makeOrder({
        id: 'b',
        reference: 'PT-4004',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-12',
        workingDaysRemaining: 1,
        neededBy: '2027-01-18',
        receivedOn: '2027-01-04',
      }),
      // Same tier, dueDate, neededBy; newer receivedOn
      makeOrder({
        id: 'c',
        reference: 'PT-4003',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-12',
        workingDaysRemaining: 1,
        neededBy: '2027-01-12',
        receivedOn: '2027-01-06',
      }),
      // Exact tie on dueDate, neededBy, receivedOn; higher ref
      makeOrder({
        id: 'd',
        reference: 'PT-4002',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-12',
        workingDaysRemaining: 1,
        neededBy: '2027-01-12',
        receivedOn: '2027-01-05',
      }),
      // Exact tie on dueDate, neededBy, receivedOn; lower ref
      makeOrder({
        id: 'e',
        reference: 'PT-4001',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-12',
        workingDaysRemaining: 1,
        neededBy: '2027-01-12',
        receivedOn: '2027-01-05',
      }),
      // Earliest dueDate wins even without neededBy
      makeOrder({
        id: 'f',
        reference: 'PT-4006',
        stage: 'RECEIVED',
        slaStatus: 'AT_RISK',
        dueDate: '2027-01-11',
        workingDaysRemaining: 0,
        neededBy: null,
        receivedOn: '2027-01-07',
      }),
    ];

    const result = service.buildRecommendations(orders, 10, '2027-01-11');
    expect(result.data.map((item) => item.reference)).toEqual([
      'PT-4006',
      'PT-4001',
      'PT-4002',
      'PT-4003',
      'PT-4004',
      'PT-4005',
    ]);
  });

  it('respects the limit parameter while preserving totalEligible', () => {
    const orders = Array.from({ length: 5 }, (_, idx) =>
      makeOrder({
        id: `id-${idx}`,
        reference: `PT-500${idx + 1}`,
        stage: 'RECEIVED',
        slaStatus: 'NORMAL',
        dueDate: `2027-01-${String(15 + idx).padStart(2, '0')}`,
        workingDaysRemaining: 4 + idx,
      }),
    );

    const result = service.buildRecommendations(orders, 2, '2027-01-11');
    expect(result.totalEligible).toBe(5);
    expect(result.selectedCount).toBe(2);
    expect(result.limit).toBe(2);
    expect(result.data.map((item) => item.reference)).toEqual(['PT-5001', 'PT-5002']);
  });

  it('handles an empty eligible list cleanly', () => {
    const result = service.buildRecommendations([], 10, '2027-01-11');
    expect(result.totalEligible).toBe(0);
    expect(result.selectedCount).toBe(0);
    expect(result.data).toEqual([]);
  });
});

import { DEFAULT_REFERENCE_DATE, SERVICE_TARGET_WORKING_DAYS } from '@papertrail/shared';
import rawOrders from '../prisma/data/sample-orders.json';
import { SlaService } from '../src/sla/sla.service';

describe('SlaService', () => {
  const slaService = new SlaService(DEFAULT_REFERENCE_DATE);

  describe('addWorkingDays', () => {
    it('counts Friday + 1 working day as Monday and Friday + 3 as Wednesday', () => {
      expect(slaService.addWorkingDays('2027-01-08', 1)).toBe('2027-01-11');
      expect(slaService.addWorkingDays('2027-01-08', 3)).toBe('2027-01-13');
    });

    it('counts Day 1 as the first working day after receivedOn and skips weekends', () => {
      expect(slaService.addWorkingDays('2027-01-08', 3)).toBe('2027-01-13');
      expect(slaService.addWorkingDays('2027-01-07', 3)).toBe('2027-01-12');
    });

    it('skips weekend when receivedOn falls on Saturday or Sunday', () => {
      expect(slaService.addWorkingDays('2027-01-02', 10)).toBe('2027-01-15');
      expect(slaService.addWorkingDays('2027-01-03', 10)).toBe('2027-01-15');
    });

    it('returns start date when adding 0 working days', () => {
      expect(slaService.addWorkingDays('2027-01-11', 0)).toBe('2027-01-11');
    });

    it('rejects negative working days and invalid calendar dates', () => {
      expect(() => slaService.addWorkingDays('2027-01-11', -1)).toThrow(/non-negative/);
      expect(() => slaService.addWorkingDays('2027-02-30', 3)).toThrow(/Invalid calendar date/);
    });
  });

  describe('workingDaysBetween', () => {
    it('computes signed working day deltas accurately across weekends', () => {
      expect(slaService.workingDaysBetween('2027-01-11', '2027-01-11')).toBe(0);
      expect(slaService.workingDaysBetween('2027-01-11', '2027-01-08')).toBe(-1);
      expect(slaService.workingDaysBetween('2027-01-08', '2027-01-11')).toBe(1);
      expect(slaService.workingDaysBetween('2027-01-08', '2027-01-12')).toBe(2);
      expect(slaService.workingDaysBetween('2027-01-11', '2027-01-13')).toBe(2);
      expect(slaService.workingDaysBetween('2027-01-11', '2027-01-14')).toBe(3);
    });
  });

  describe('classifyOrder', () => {
    it('never classifies DELIVERED orders as late or at risk', () => {
      const result = slaService.classifyOrder({
        receivedOn: '2026-12-21',
        stageSince: '2027-01-05',
        neededBy: null,
        stage: 'DELIVERED',
        targetWorkingDays: 7,
        referenceDate: '2027-01-11',
      });

      expect(result.dueDate).toBe('2026-12-30');
      expect(result.status).toBe('COMPLETED');
      expect(result.isLate).toBe(false);
      expect(result.isAtRisk).toBe(false);
    });

    it('treats today and the next two working days as AT_RISK across a weekend', () => {
      const mon = slaService.classifyOrder({
        receivedOn: '2027-01-06',
        stageSince: '2027-01-06',
        neededBy: null,
        stage: 'RECEIVED',
        targetWorkingDays: 3,
        referenceDate: '2027-01-08',
      });
      const tue = slaService.classifyOrder({
        receivedOn: '2027-01-07',
        stageSince: '2027-01-07',
        neededBy: null,
        stage: 'RECEIVED',
        targetWorkingDays: 3,
        referenceDate: '2027-01-08',
      });
      const wed = slaService.classifyOrder({
        receivedOn: '2027-01-08',
        stageSince: '2027-01-08',
        neededBy: null,
        stage: 'RECEIVED',
        targetWorkingDays: 3,
        referenceDate: '2027-01-08',
      });

      expect(mon.status).toBe('AT_RISK');
      expect(tue.status).toBe('AT_RISK');
      expect(wed.status).toBe('NORMAL');
    });

    it('classifies all 12 sample orders accurately against 2027-01-11', () => {
      const results = new Map(
        rawOrders.map((order) => {
          const target =
            SERVICE_TARGET_WORKING_DAYS[order.service as keyof typeof SERVICE_TARGET_WORKING_DAYS];
          const sla = slaService.classifyOrder({
            receivedOn: order.receivedOn,
            stageSince: order.stageSince,
            neededBy: order.neededBy,
            stage: order.stage as
              'RECEIVED' | 'DOCS_CHECKED' | 'SUBMITTED' | 'ISSUED' | 'DELIVERED' | 'ON_HOLD',
            targetWorkingDays: target,
            referenceDate: DEFAULT_REFERENCE_DATE,
          });
          return [order.reference, sla];
        }),
      );

      expect(results.get('PT-1001')?.status).toBe('LATE');
      expect(results.get('PT-1001')?.dueDate).toBe('2027-01-07');
      expect(results.get('PT-1002')?.status).toBe('AT_RISK');
      expect(results.get('PT-1002')?.dueDate).toBe('2027-01-11');
      expect(results.get('PT-1003')?.status).toBe('AT_RISK');
      expect(results.get('PT-1003')?.dueDate).toBe('2027-01-12');
      expect(results.get('PT-1004')?.status).toBe('NORMAL');
      expect(results.get('PT-1004')?.dueDate).toBe('2027-01-18');
      expect(results.get('PT-1005')?.status).toBe('COMPLETED');
      expect(results.get('PT-1005')?.isLate).toBe(false);
      expect(results.get('PT-1006')?.status).toBe('NORMAL');
      expect(results.get('PT-1006')?.dueDate).toBe('2027-01-15');
      expect(results.get('PT-1007')?.status).toBe('AT_RISK');
      expect(results.get('PT-1007')?.dueDate).toBe('2027-01-13');
      expect(results.get('PT-1008')?.status).toBe('AT_RISK');
      expect(results.get('PT-1008')?.dueDate).toBe('2027-01-13');
      expect(results.get('PT-1009')?.status).toBe('LATE');
      expect(results.get('PT-1009')?.dueDate).toBe('2027-01-06');
      expect(results.get('PT-1010')?.status).toBe('LATE');
      expect(results.get('PT-1010')?.dueDate).toBe('2027-01-08');
      expect(results.get('PT-1011')?.status).toBe('NORMAL');
      expect(results.get('PT-1011')?.dueDate).toBe('2027-01-22');
      expect(results.get('PT-1012')?.status).toBe('LATE');
      expect(results.get('PT-1012')?.dueDate).toBe('2027-01-08');
    });

    it('updates classifications dynamically when the configured reference date changes', () => {
      const base = {
        receivedOn: '2026-12-31',
        stageSince: '2027-01-04',
        neededBy: '2027-01-13',
        stage: 'DOCS_CHECKED' as const,
        targetWorkingDays: SERVICE_TARGET_WORKING_DAYS.APOSTILLE,
      };

      expect(slaService.classifyOrder({ ...base, referenceDate: '2027-01-06' }).status).toBe(
        'NORMAL',
      );
      expect(slaService.classifyOrder({ ...base, referenceDate: '2027-01-07' }).status).toBe(
        'AT_RISK',
      );
      expect(slaService.classifyOrder({ ...base, referenceDate: '2027-01-08' }).status).toBe(
        'AT_RISK',
      );
      expect(slaService.classifyOrder({ ...base, referenceDate: '2027-01-11' }).status).toBe(
        'AT_RISK',
      );
      expect(slaService.classifyOrder({ ...base, referenceDate: '2027-01-12' }).status).toBe(
        'LATE',
      );
    });
  });
});

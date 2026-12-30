import {
  AT_RISK_WINDOW_WORKING_DAYS,
  type OrderStage,
  type SlaInfo,
  type SlaStatus,
  isValidIsoCalendarDate,
} from '@papertrail/shared';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ClassifyOrderParams {
  receivedOn: string;
  stageSince: string;
  neededBy: string | null;
  stage: OrderStage;
  targetWorkingDays: number;
  referenceDate?: string;
}

export class SlaService {
  constructor(private readonly referenceDate: string) {}

  getReferenceDate(): string {
    return this.referenceDate;
  }

  /**
   * Parses a date-only YYYY-MM-DD string into a UTC midnight Date.
   */
  parseIsoDate(isoDate: string): Date {
    if (!isValidIsoCalendarDate(isoDate)) {
      throw new Error(`Invalid calendar date: ${isoDate}`);
    }
    const [year, month, day] = isoDate.split('-').map(Number);
    return new Date(Date.UTC(year!, month! - 1, day!));
  }

  /**
   * Formats a Date into a date-only YYYY-MM-DD string using UTC fields.
   */
  formatUtcDate(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Monday (1) through Friday (5) are working days; weekends are ignored.
   */
  isWorkingDay(date: Date): boolean {
    const dayOfWeek = date.getUTCDay();
    return dayOfWeek >= 1 && dayOfWeek <= 5;
  }

  /**
   * Day 1 is the first working day strictly after startDateIso.
   */
  addWorkingDays(startDateIso: string, workingDays: number): string {
    if (!Number.isInteger(workingDays) || workingDays < 0) {
      throw new Error(`workingDays must be a non-negative integer, received: ${workingDays}`);
    }

    const cursor = this.parseIsoDate(startDateIso);
    let remaining = workingDays;

    while (remaining > 0) {
      cursor.setTime(cursor.getTime() + MS_PER_DAY);
      if (this.isWorkingDay(cursor)) {
        remaining -= 1;
      }
    }

    return this.formatUtcDate(cursor);
  }

  /**
   * Returns the signed count of working days (Mon-Fri) between two calendar dates.
   * Positive when toIso > fromIso, negative when toIso < fromIso, 0 when equal.
   */
  workingDaysBetween(fromIso: string, toIso: string): number {
    if (fromIso === toIso) {
      return 0;
    }

    const isForward = toIso > fromIso;
    const start = this.parseIsoDate(isForward ? fromIso : toIso);
    const end = this.parseIsoDate(isForward ? toIso : fromIso);
    const endTime = end.getTime();

    let count = 0;
    while (start.getTime() < endTime) {
      start.setTime(start.getTime() + MS_PER_DAY);
      if (this.isWorkingDay(start)) {
        count += 1;
      }
    }

    return isForward ? count : -count;
  }

  calculateDueDate(receivedOnIso: string, targetWorkingDays: number): string {
    return this.addWorkingDays(receivedOnIso, targetWorkingDays);
  }

  classifyOrder(params: ClassifyOrderParams): SlaInfo {
    const referenceDate = params.referenceDate ?? this.getReferenceDate();
    const dueDate = this.calculateDueDate(params.receivedOn, params.targetWorkingDays);
    const workingDaysRemaining = this.workingDaysBetween(referenceDate, dueDate);
    const workingDaysInStage = Math.max(
      0,
      this.workingDaysBetween(params.stageSince, referenceDate),
    );
    const isNeededByTighter = params.neededBy !== null && params.neededBy < dueDate;

    let status: SlaStatus;
    if (params.stage === 'DELIVERED') {
      status = 'COMPLETED';
    } else if (dueDate < referenceDate) {
      status = 'LATE';
    } else if (workingDaysRemaining <= AT_RISK_WINDOW_WORKING_DAYS) {
      status = 'AT_RISK';
    } else {
      status = 'NORMAL';
    }

    return {
      status,
      dueDate,
      referenceDate,
      workingDaysRemaining,
      workingDaysInStage,
      isLate: status === 'LATE',
      isAtRisk: status === 'AT_RISK',
      isNeededByTighter,
    };
  }
}

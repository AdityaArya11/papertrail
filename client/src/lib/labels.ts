import {
  type OrderEventType,
  type OrderStage,
  type ServiceCode,
  type SlaStatus,
} from '@papertrail/shared';

export const SERVICE_LABELS: Record<ServiceCode, string> = {
  POLICE_CERT: 'Police Certificate',
  APOSTILLE: 'Apostille',
  FINGERPRINT: 'Fingerprinting',
};

export const STAGE_LABELS: Record<OrderStage, string> = {
  RECEIVED: 'Received',
  DOCS_CHECKED: 'Docs Checked',
  SUBMITTED: 'Submitted',
  ISSUED: 'Issued',
  DELIVERED: 'Delivered',
  ON_HOLD: 'On Hold',
};

export const SLA_STATUS_LABELS: Record<SlaStatus, string> = {
  LATE: 'Late',
  AT_RISK: 'At Risk',
  NORMAL: 'Normal',
  COMPLETED: 'Completed',
};

export const EVENT_TYPE_LABELS: Record<OrderEventType, string> = {
  ORDER_CREATED: 'Order Created',
  STAGE_ADVANCED: 'Stage Advanced',
  ORDER_PUT_ON_HOLD: 'Placed On Hold',
  ORDER_RESUMED: 'Resumed From Hold',
};

export function formatIsoDate(isoDate: string | null): string {
  if (!isoDate) return '—';
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return (
    new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
      hour12: false,
    }).format(date) + ' UTC'
  );
}

export function formatWorkingDayDelta(workingDaysRemaining: number, status: SlaStatus): string {
  if (status === 'COMPLETED') return 'Delivered';
  if (workingDaysRemaining < 0) {
    const overdue = Math.abs(workingDaysRemaining);
    return `${overdue} working ${overdue === 1 ? 'day' : 'days'} overdue`;
  }
  if (workingDaysRemaining === 0) return 'Due today';
  return `${workingDaysRemaining} working ${workingDaysRemaining === 1 ? 'day' : 'days'} left`;
}

import { type OrderStage, type SlaStatus } from '@papertrail/shared';
import { Badge } from '@/components/ui/badge';
import { SLA_STATUS_LABELS, STAGE_LABELS } from '@/lib/labels';

export function StageBadge({ stage }: { stage: OrderStage }) {
  const variant =
    stage === 'ON_HOLD'
      ? 'onHold'
      : stage === 'DELIVERED'
        ? 'completed'
        : stage === 'ISSUED'
          ? 'default'
          : 'secondary';

  return <Badge variant={variant}>{STAGE_LABELS[stage]}</Badge>;
}

export function SlaStatusBadge({ status }: { status: SlaStatus }) {
  const variant =
    status === 'LATE'
      ? 'late'
      : status === 'AT_RISK'
        ? 'atRisk'
        : status === 'COMPLETED'
          ? 'completed'
          : 'normal';

  return <Badge variant={variant}>{SLA_STATUS_LABELS[status]}</Badge>;
}

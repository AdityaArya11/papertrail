import { type PrioritiesResponseDto } from '@papertrail/shared';
import { AlertCircle, AlertTriangle, ArrowUpRight, Clock, Info, ListOrdered } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { SlaStatusBadge } from '@/components/status-badges';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatIsoDate, SERVICE_LABELS, STAGE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

interface TodaysFocusSectionProps {
  priorities: PrioritiesResponseDto | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function TodaysFocusSection({
  priorities,
  loading,
  error,
  onRetry,
}: TodaysFocusSectionProps) {
  const [showLogic, setShowLogic] = useState(false);

  return (
    <section
      aria-label="Today's Focus priority recommendations"
      className="bg-card overflow-hidden rounded-lg border shadow-2xs"
    >
      <div className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <ListOrdered className="size-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-neutral-100">
              Today&apos;s Focus
            </h2>
            {priorities && !loading ? (
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                Top {priorities.selectedCount} of {priorities.totalEligible} eligible
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-500 dark:text-neutral-400">
            Deterministic queue ranked by SLA tier, internal actionability, and effective deadline.
          </p>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowLogic((prev) => !prev)}
          aria-expanded={showLogic}
        >
          <Info className="size-3.5" />
          {showLogic ? 'Hide ranking logic' : 'How orders are ranked'}
        </Button>
      </div>

      {showLogic ? (
        <div className="space-y-2 border-b bg-slate-50/80 px-5 py-3.5 text-xs text-slate-700 dark:bg-neutral-900/60 dark:text-neutral-300">
          <p>
            <span className="font-semibold text-slate-900 dark:text-neutral-100">
              Selection rules:
            </span>{' '}
            {priorities?.rulesSummary ??
              'Excludes Delivered and On-Hold orders. Ranks Late first, then At Risk, then Normal. Within each tier, internal actionable stages rank ahead of external Submitted waits, then sorted by effective deadline min(SLA due date, customer needed-by date), needed-by presence, stage readiness, oldest received date, and order reference.'}
          </p>
          <p className="rounded-md border border-amber-200 bg-amber-50/80 px-3 py-2 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
            <span className="font-semibold">Limitation:</span>{' '}
            {priorities?.limitations ??
              'Uses order deadlines and stage readiness only — not estimated work duration or exact external authority turnaround times.'}
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
          <AlertCircle className="size-6 text-red-500 dark:text-red-400" />
          <p className="text-sm text-slate-600 dark:text-neutral-300">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : loading ? (
        <div className="space-y-2.5 p-5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-12 w-full" />
          ))}
        </div>
      ) : !priorities || priorities.data.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-neutral-400">
          No eligible open orders require attention right now. Delivered and on-hold orders are
          excluded from Today&apos;s Focus.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-neutral-800/80">
          {priorities.data.map((item) => (
            <div
              key={item.orderId}
              className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/70 md:flex-row md:items-center md:justify-between dark:hover:bg-neutral-900/70"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={cn(
                    'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border text-xs font-semibold tabular-nums',
                    item.slaStatus === 'LATE'
                      ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200'
                      : item.slaStatus === 'AT_RISK'
                        ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200',
                  )}
                  aria-label={`Rank ${item.rank}`}
                >
                  #{item.rank}
                </span>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/orders/${encodeURIComponent(item.orderId)}`}
                      className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {item.reference}
                    </Link>
                    <span className="text-sm font-medium text-slate-900 dark:text-neutral-100">
                      {item.customerName}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-neutral-400">
                      {SERVICE_LABELS[item.service]} · {STAGE_LABELS[item.stage]}
                    </span>
                    {!item.isActionableInternally ? (
                      <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                        External wait
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-neutral-400">{item.reason}</p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2.5 pl-10 md:pl-0">
                <div className="text-left md:text-right">
                  <div className="text-xs font-medium text-slate-900 tabular-nums dark:text-neutral-100">
                    {item.isNeededByTighter
                      ? `Need by ${formatIsoDate(item.effectiveDueDate)}`
                      : `Due ${formatIsoDate(item.dueDate)}`}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 tabular-nums md:justify-end dark:text-neutral-400">
                    <Clock className="size-3" />
                    <span>
                      {item.workingDaysInStage} wd in stage
                      {item.isNeededByTighter ? ` · SLA ${formatIsoDate(item.dueDate)}` : ''}
                    </span>
                  </div>
                </div>
                <SlaStatusBadge status={item.slaStatus} />
                <Link
                  to={`/orders/${encodeURIComponent(item.orderId)}`}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-800 dark:hover:text-white"
                >
                  Open
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && priorities && priorities.excludedOnHold.total > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-t bg-orange-50/70 px-5 py-2.5 text-xs text-orange-950 dark:border-neutral-800 dark:bg-orange-950/40 dark:text-orange-200">
          <AlertTriangle className="size-3.5 shrink-0 text-orange-700 dark:text-orange-400" />
          <span>
            <span className="font-semibold">
              {priorities.excludedOnHold.total} on-hold{' '}
              {priorities.excludedOnHold.total === 1 ? 'order' : 'orders'} excluded
            </span>
            {priorities.excludedOnHold.lateCount > 0
              ? ` (${priorities.excludedOnHold.lateCount} past SLA due date)`
              : ''}
            {priorities.excludedOnHold.missingReasonReferences.length > 0
              ? ` · Missing hold reason: ${priorities.excludedOnHold.missingReasonReferences.join(', ')}`
              : ''}
            . Filter the table below by <span className="font-medium">On Hold</span> to review.
          </span>
        </div>
      ) : null}
    </section>
  );
}

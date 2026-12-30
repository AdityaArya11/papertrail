import { type OrderEventDto } from '@papertrail/shared';
import { ArrowRight, CheckCircle2, FilePlus2, PauseCircle, PlayCircle } from 'lucide-react';
import { EVENT_TYPE_LABELS, formatDateTime, STAGE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

interface OrderTimelineProps {
  events: OrderEventDto[];
}

function EventIcon({ eventType }: { eventType: OrderEventDto['eventType'] }) {
  switch (eventType) {
    case 'ORDER_CREATED':
      return <FilePlus2 className="size-3.5 text-slate-600 dark:text-neutral-300" />;
    case 'STAGE_ADVANCED':
      return <CheckCircle2 className="size-3.5 text-blue-700 dark:text-blue-400" />;
    case 'ORDER_PUT_ON_HOLD':
      return <PauseCircle className="size-3.5 text-orange-700 dark:text-orange-400" />;
    case 'ORDER_RESUMED':
      return <PlayCircle className="size-3.5 text-emerald-700 dark:text-emerald-400" />;
  }
}

function eventMarkerClass(eventType: OrderEventDto['eventType'], isLatest: boolean): string {
  if (isLatest) {
    if (eventType === 'ORDER_PUT_ON_HOLD') {
      return 'border-orange-400 bg-orange-50 dark:border-orange-500 dark:bg-orange-950/70';
    }
    if (eventType === 'ORDER_RESUMED') {
      return 'border-emerald-400 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/70';
    }
    return 'border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/70';
  }
  return 'border-slate-300 bg-white dark:border-neutral-700 dark:bg-neutral-950';
}

export function OrderTimeline({ events }: OrderTimelineProps) {
  if (events.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-500 dark:text-neutral-400">
        No lifecycle events have been recorded for this order yet.
      </p>
    );
  }

  return (
    <ol
      className="relative space-y-5 border-l border-slate-200 pl-6 dark:border-neutral-700"
      aria-label="Order history timeline"
    >
      {events.map((event, index) => {
        const isLatest = index === events.length - 1;
        const metadata = event.metadata;
        const emailNormalizedFrom =
          metadata && typeof metadata.emailNormalizedFrom === 'string'
            ? metadata.emailNormalizedFrom
            : null;
        const dataQualityIssues =
          metadata && Array.isArray(metadata.dataQualityIssues) ? metadata.dataQualityIssues : [];

        return (
          <li key={event.id} className="relative">
            <span
              className={cn(
                'absolute top-0.5 -left-[35px] flex size-6 items-center justify-center rounded-full border-2',
                eventMarkerClass(event.eventType, isLatest),
              )}
              aria-hidden="true"
            >
              <EventIcon eventType={event.eventType} />
            </span>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-slate-900 dark:text-neutral-100">
                  {EVENT_TYPE_LABELS[event.eventType]}
                </span>
                {isLatest ? (
                  <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-blue-700 uppercase dark:bg-blue-950/70 dark:text-blue-300">
                    Latest
                  </span>
                ) : null}
              </div>

              {event.fromStage && event.toStage ? (
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-neutral-400">
                  <span className="rounded border bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                    {STAGE_LABELS[event.fromStage]}
                  </span>
                  <ArrowRight className="size-3 text-slate-400 dark:text-neutral-500" />
                  <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200">
                    {STAGE_LABELS[event.toStage]}
                  </span>
                </div>
              ) : event.toStage ? (
                <div className="text-xs text-slate-600 dark:text-neutral-400">
                  Initial stage:{' '}
                  <span className="rounded border bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                    {STAGE_LABELS[event.toStage]}
                  </span>
                </div>
              ) : null}

              {event.reason ? (
                <p className="rounded-md border border-orange-200 bg-orange-50/70 px-3 py-2 text-xs text-orange-900 dark:border-orange-800/70 dark:bg-orange-950/50 dark:text-orange-200">
                  <span className="font-medium">Reason:</span> {event.reason}
                </p>
              ) : null}

              {dataQualityIssues.includes('MISSING_HOLD_REASON') ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                  Legacy import note: hold reason was missing in source data and was not invented.
                </p>
              ) : null}

              {emailNormalizedFrom ? (
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  Email normalized during import from{' '}
                  <span className="font-mono text-slate-700 dark:text-neutral-200">
                    {emailNormalizedFrom}
                  </span>
                  .
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-neutral-400">
                <span>
                  By{' '}
                  <span className="font-medium text-slate-700 dark:text-neutral-200">
                    {event.actorName}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

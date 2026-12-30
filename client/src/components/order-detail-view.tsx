import { ACTIVE_ORDER_STAGES, type OrderDetailDto } from '@papertrail/shared';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { OrderTimeline } from '@/components/order-timeline';
import { SlaStatusBadge, StageBadge } from '@/components/status-badges';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { WorkflowActionDialog, type WorkflowActionType } from '@/components/workflow-action-dialog';
import { advanceOrder, ApiError, fetchOrderDetail, holdOrder, resumeOrder } from '@/lib/api';
import { formatIsoDate, formatWorkingDayDelta, SERVICE_LABELS, STAGE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

interface OrderDetailViewProps {
  orderId: string;
}

export function OrderDetailView({ orderId }: OrderDetailViewProps) {
  const [order, setOrder] = useState<OrderDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeAction, setActiveAction] = useState<WorkflowActionType | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const data = await fetchOrderDetail(orderId);
      setOrder(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(
          err instanceof ApiError ? err.message : 'Unable to load order details. Please retry.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const handleConfirmAction = async (payload: {
    action: WorkflowActionType;
    actorName: string;
    reason?: string;
  }) => {
    if (!order) return;

    setSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const lock = {
        actorName: payload.actorName,
        expectedStage: order.stage,
        expectedUpdatedAt: order.updatedAt,
      };

      if (payload.action === 'advance') {
        await advanceOrder(order.id, lock);
      } else if (payload.action === 'hold') {
        await holdOrder(order.id, { ...lock, reason: payload.reason ?? '' });
      } else {
        await resumeOrder(order.id, lock);
      }

      // Never assume local state: always refetch authoritative order + history from the backend
      const refreshed = await fetchOrderDetail(order.id);
      setOrder(refreshed);
      setActiveAction(null);

      const actionLabel =
        payload.action === 'advance'
          ? `Order advanced to ${STAGE_LABELS[refreshed.stage]}.`
          : payload.action === 'hold'
            ? 'Order placed on hold and audit history updated.'
            : `Order resumed to ${STAGE_LABELS[refreshed.stage]}.`;
      setSuccessMessage(actionLabel);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : 'The transition could not be completed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeStageIndex =
    order && order.stage !== 'ON_HOLD' ? ACTIVE_ORDER_STAGES.indexOf(order.stage) : -1;

  return (
    <div className="bg-background min-h-screen">
      <AppHeader referenceDate={order?.sla.referenceDate} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100"
          >
            <ArrowLeft className="size-4" />
            Back to Operations Dashboard
          </Link>
        </div>

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full rounded-lg" />
            <div className="grid gap-6 lg:grid-cols-3">
              <Skeleton className="h-80 rounded-lg lg:col-span-2" />
              <Skeleton className="h-64 rounded-lg" />
            </div>
          </div>
        ) : notFound ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <AlertCircle className="size-8 text-slate-400 dark:text-neutral-500" />
              <h1 className="text-lg font-semibold text-slate-900 dark:text-neutral-100">
                Order not found
              </h1>
              <p className="text-sm text-slate-500 dark:text-neutral-400">
                The requested order could not be found. It may have been removed or the link may be
                incorrect.
              </p>
              <Link
                to="/"
                className="mt-2 inline-flex h-9 items-center rounded-md border bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                Return to Dashboard
              </Link>
            </CardContent>
          </Card>
        ) : error ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <AlertCircle className="size-8 text-red-500 dark:text-red-400" />
              <h1 className="text-lg font-semibold text-slate-900 dark:text-neutral-100">
                Unable to load order
              </h1>
              <p className="text-sm text-slate-500 dark:text-neutral-400">{error}</p>
              <Button variant="outline" size="sm" onClick={() => void loadOrder()}>
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : order ? (
          <>
            {/* Feedback Banner */}
            {successMessage ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <CheckCircle2 className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span>{successMessage}</span>
              </div>
            ) : null}

            {/* Legacy Data Quality Alert */}
            {order.dataQualityIssues.includes('MISSING_HOLD_REASON') ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <div>
                  <p className="font-medium">Legacy data-quality notice</p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-300/90">
                    This order was imported on hold without a recorded hold reason. No reason has
                    been invented.
                  </p>
                </div>
              </div>
            ) : null}

            {/* Order Header */}
            <div className="bg-card flex flex-col gap-4 rounded-lg border p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-neutral-100">
                    {order.reference}
                  </h1>
                  <StageBadge stage={order.stage} />
                  <SlaStatusBadge status={order.sla.status} />
                </div>
                <p className="text-sm text-slate-600 dark:text-neutral-400">
                  {order.customerName} · {SERVICE_LABELS[order.service]}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void loadOrder()}>
                <RefreshCw className="size-3.5" />
                Refresh
              </Button>
            </div>

            {/* Workflow Progress Bar */}
            <div className="bg-card rounded-lg border p-5 shadow-2xs">
              <p className="mb-3 text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-neutral-400">
                Workflow Progress
                {order.stage === 'ON_HOLD' && order.heldFrom ? (
                  <span className="ml-2 font-normal text-orange-700 normal-case dark:text-orange-400">
                    Paused from {STAGE_LABELS[order.heldFrom]}
                  </span>
                ) : null}
              </p>
              <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {ACTIVE_ORDER_STAGES.map((stage, index) => {
                  const isComplete = activeStageIndex !== -1 && index < activeStageIndex;
                  const isCurrent = activeStageIndex === index;
                  const isHeldFrom = order.stage === 'ON_HOLD' && order.heldFrom === stage;

                  return (
                    <li
                      key={stage}
                      className={cn(
                        'flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium',
                        isComplete
                          ? 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200'
                          : isCurrent
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : isHeldFrom
                              ? 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-700/80 dark:bg-orange-950/60 dark:text-orange-200'
                              : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-400',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px]',
                          isComplete
                            ? 'bg-blue-700 text-white dark:bg-blue-500'
                            : isCurrent
                              ? 'bg-white text-blue-700'
                              : isHeldFrom
                                ? 'bg-orange-200 text-orange-900 dark:bg-orange-800/70 dark:text-orange-100'
                                : 'bg-slate-200 text-slate-600 dark:bg-neutral-700 dark:text-neutral-300',
                        )}
                      >
                        {isComplete ? <Check className="size-3" /> : index + 1}
                      </span>
                      <span className="truncate">{STAGE_LABELS[stage]}</span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Left 2 columns: Details + Timeline */}
              <div className="space-y-6 lg:col-span-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Order Details</CardTitle>
                    <CardDescription>
                      Customer record, SLA deadline, and current workflow information.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          Order Reference
                        </dt>
                        <dd className="mt-1 font-medium text-slate-900 dark:text-neutral-100">
                          {order.reference}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          Service
                        </dt>
                        <dd className="mt-1 text-slate-900 dark:text-neutral-100">
                          {SERVICE_LABELS[order.service]}{' '}
                          <span className="text-xs text-slate-500 dark:text-neutral-400">
                            ({order.targetWorkingDays} working days)
                          </span>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          Customer Name
                        </dt>
                        <dd className="mt-1 font-medium text-slate-900 dark:text-neutral-100">
                          {order.customerName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          Customer Email
                        </dt>
                        <dd className="mt-1 break-all text-slate-900 dark:text-neutral-100">
                          {order.email}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          Current Stage
                        </dt>
                        <dd className="mt-1 flex flex-wrap items-center gap-2">
                          <StageBadge stage={order.stage} />
                          <span className="text-xs text-slate-500 dark:text-neutral-400">
                            since {formatIsoDate(order.stageSince)}
                          </span>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          SLA Status
                        </dt>
                        <dd className="mt-1 flex flex-wrap items-center gap-2">
                          <SlaStatusBadge status={order.sla.status} />
                          <span className="text-xs text-slate-500 dark:text-neutral-400">
                            {formatWorkingDayDelta(
                              order.sla.workingDaysRemaining,
                              order.sla.status,
                            )}
                          </span>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          Received Date
                        </dt>
                        <dd className="mt-1 text-slate-900 tabular-nums dark:text-neutral-100">
                          {formatIsoDate(order.receivedOn)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          SLA Due Date
                        </dt>
                        <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-neutral-100">
                          {formatIsoDate(order.sla.dueDate)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                          Customer Needed-By Date
                        </dt>
                        <dd className="mt-1 text-slate-900 tabular-nums dark:text-neutral-100">
                          {formatIsoDate(order.neededBy)}
                          {order.sla.isNeededByTighter ? (
                            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                              Earlier than SLA
                            </span>
                          ) : null}
                        </dd>
                      </div>
                      {order.stage === 'ON_HOLD' ? (
                        <div>
                          <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                            Previous Stage
                          </dt>
                          <dd className="mt-1 text-slate-900 dark:text-neutral-100">
                            {order.heldFrom ? STAGE_LABELS[order.heldFrom] : '—'}
                          </dd>
                        </div>
                      ) : null}
                      {order.stage === 'ON_HOLD' || order.holdReason ? (
                        <div className="sm:col-span-2">
                          <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                            Hold Reason
                          </dt>
                          <dd className="mt-1 rounded-md border border-orange-200 bg-orange-50/70 px-3 py-2 text-sm text-orange-950 dark:border-orange-800/70 dark:bg-orange-950/50 dark:text-orange-200">
                            {order.holdReason ?? (
                              <span className="text-amber-900 italic dark:text-amber-300">
                                Not recorded (legacy order imported without a hold reason).
                              </span>
                            )}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Order History</CardTitle>
                    <CardDescription>
                      Append-only audit trail ({order.history.length}{' '}
                      {order.history.length === 1 ? 'event' : 'events'}).
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <OrderTimeline events={order.history} />
                  </CardContent>
                </Card>
              </div>

              {/* Right column: Workflow Actions */}
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Workflow Actions</CardTitle>
                    <CardDescription>
                      All transitions are validated and recorded by the backend.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {order.allowedActions.canAdvance && order.allowedActions.nextStage ? (
                      <Button
                        className="w-full justify-between"
                        onClick={() => {
                          setSubmitError(null);
                          setActiveAction('advance');
                        }}
                      >
                        <span>Advance to {STAGE_LABELS[order.allowedActions.nextStage]}</span>
                        <ArrowRight className="size-4" />
                      </Button>
                    ) : null}

                    {order.allowedActions.canHold ? (
                      <Button
                        variant="warning"
                        className="w-full justify-between"
                        onClick={() => {
                          setSubmitError(null);
                          setActiveAction('hold');
                        }}
                      >
                        <span>Put on hold</span>
                        <PauseCircle className="size-4" />
                      </Button>
                    ) : null}

                    {order.allowedActions.canResume ? (
                      <Button
                        className="w-full justify-between"
                        onClick={() => {
                          setSubmitError(null);
                          setActiveAction('resume');
                        }}
                      >
                        <span>
                          Resume
                          {order.heldFrom ? ` to ${STAGE_LABELS[order.heldFrom]}` : ' from hold'}
                        </span>
                        <PlayCircle className="size-4" />
                      </Button>
                    ) : null}

                    {!order.allowedActions.canAdvance &&
                    !order.allowedActions.canHold &&
                    !order.allowedActions.canResume ? (
                      <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-3 text-sm text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-200">
                        This order has been delivered and no further workflow actions are available.
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              </div>
            </div>

            <WorkflowActionDialog
              action={activeAction}
              order={order}
              submitting={submitting}
              submitError={submitError}
              onClose={() => {
                if (!submitting) {
                  setActiveAction(null);
                  setSubmitError(null);
                }
              }}
              onConfirm={handleConfirmAction}
            />
          </>
        ) : null}
      </main>
    </div>
  );
}

import {
  type EnrichedOrderDto,
  ORDER_STAGES,
  type OrderStage,
  type OrdersSummaryDto,
  type OrderTransitionResponseDto,
  type PrioritiesResponseDto,
  type SortDirection,
} from '@papertrail/shared';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { CreateOrderDialog } from '@/components/create-order-dialog';
import { SlaStatusBadge, StageBadge } from '@/components/status-badges';
import { TodaysFocusSection } from '@/components/todays-focus-section';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, fetchOrderPriorities, fetchOrders, fetchOrdersSummary } from '@/lib/api';
import { formatIsoDate, formatWorkingDayDelta, SERVICE_LABELS, STAGE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

type SlaFilter = 'ALL' | 'LATE' | 'AT_RISK';

interface KpiCardConfig {
  key: 'total' | 'open' | 'late' | 'atRisk' | 'onHold' | 'delivered';
  label: string;
  accentClass: string;
  activeClass: string;
}

const KPI_CARDS: KpiCardConfig[] = [
  {
    key: 'total',
    label: 'Total Orders',
    accentClass: 'text-slate-900 dark:text-neutral-100',
    activeClass: 'ring-2 ring-blue-600 border-blue-300 dark:border-blue-500',
  },
  {
    key: 'open',
    label: 'Open Orders',
    accentClass: 'text-blue-700 dark:text-blue-400',
    activeClass: 'ring-2 ring-blue-600 border-blue-300 dark:border-blue-500',
  },
  {
    key: 'late',
    label: 'Late Orders',
    accentClass: 'text-red-700 dark:text-red-400',
    activeClass: 'ring-2 ring-red-500 border-red-300 dark:border-red-500',
  },
  {
    key: 'atRisk',
    label: 'At-Risk Orders',
    accentClass: 'text-amber-700 dark:text-amber-400',
    activeClass: 'ring-2 ring-amber-500 border-amber-300 dark:border-amber-500',
  },
  {
    key: 'onHold',
    label: 'On-Hold Orders',
    accentClass: 'text-orange-700 dark:text-orange-400',
    activeClass: 'ring-2 ring-orange-500 border-orange-300 dark:border-orange-500',
  },
  {
    key: 'delivered',
    label: 'Delivered Orders',
    accentClass: 'text-sky-700 dark:text-sky-400',
    activeClass: 'ring-2 ring-sky-500 border-sky-300 dark:border-sky-500',
  },
];

export function OperationsDashboard() {
  const [summary, setSummary] = useState<OrdersSummaryDto | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [priorities, setPriorities] = useState<PrioritiesResponseDto | null>(null);
  const [prioritiesLoading, setPrioritiesLoading] = useState(true);
  const [prioritiesError, setPrioritiesError] = useState<string | null>(null);

  const [orders, setOrders] = useState<EnrichedOrderDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [referenceDate, setReferenceDate] = useState<string | undefined>(undefined);

  const [stageFilter, setStageFilter] = useState<OrderStage | 'ALL'>('ALL');
  const [slaFilter, setSlaFilter] = useState<SlaFilter>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<SortDirection>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createdNotice, setCreatedNotice] = useState<{
    id: string;
    reference: string;
    dueDate: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const result = await fetchOrdersSummary();
      setSummary(result);
      setReferenceDate(result.referenceDate);
    } catch (error) {
      setSummaryError(
        error instanceof ApiError
          ? error.message
          : 'Failed to load dashboard metrics. Please try again.',
      );
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadPriorities = useCallback(async () => {
    setPrioritiesLoading(true);
    setPrioritiesError(null);
    try {
      const result = await fetchOrderPriorities(10);
      setPriorities(result);
    } catch (error) {
      setPrioritiesError(
        error instanceof ApiError
          ? error.message
          : "Failed to load Today's Focus recommendations. Please try again.",
      );
    } finally {
      setPrioritiesLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const result = await fetchOrders({
        stage: stageFilter === 'ALL' ? undefined : stageFilter,
        late: slaFilter === 'LATE' ? true : undefined,
        atRisk: slaFilter === 'AT_RISK' ? true : undefined,
        search: debouncedSearch || undefined,
        sortBy: 'dueDate',
        sortOrder,
        page,
        pageSize,
      });
      setOrders(result.data);
      setTotal(result.meta.total);
      setTotalPages(result.meta.totalPages);
      setReferenceDate(result.meta.referenceDate);
    } catch (error) {
      setOrdersError(
        error instanceof ApiError ? error.message : 'Failed to load orders. Please try again.',
      );
    } finally {
      setOrdersLoading(false);
    }
  }, [stageFilter, slaFilter, debouncedSearch, sortOrder, page, pageSize]);

  useEffect(() => {
    void loadSummary();
    void loadPriorities();
  }, [loadSummary, loadPriorities]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleRefresh = () => {
    void loadSummary();
    void loadPriorities();
    void loadOrders();
  };

  const handleOrderCreated = (result: OrderTransitionResponseDto) => {
    setCreatedNotice({
      id: result.order.id,
      reference: result.order.reference,
      dueDate: result.order.sla.dueDate,
    });
    handleRefresh();
  };

  const clearFilters = () => {
    setStageFilter('ALL');
    setSlaFilter('ALL');
    setSearchInput('');
    setDebouncedSearch('');
    setSortOrder('asc');
    setPage(1);
  };

  const hasActiveFilters =
    stageFilter !== 'ALL' || slaFilter !== 'ALL' || debouncedSearch.length > 0;

  const handleKpiClick = (key: KpiCardConfig['key']) => {
    setPage(1);
    if (key === 'total' || key === 'open') {
      setStageFilter('ALL');
      setSlaFilter('ALL');
    } else if (key === 'late') {
      setStageFilter('ALL');
      setSlaFilter('LATE');
    } else if (key === 'atRisk') {
      setStageFilter('ALL');
      setSlaFilter('AT_RISK');
    } else if (key === 'onHold') {
      setSlaFilter('ALL');
      setStageFilter('ON_HOLD');
    } else if (key === 'delivered') {
      setSlaFilter('ALL');
      setStageFilter('DELIVERED');
    }
  };

  const isKpiActive = (key: KpiCardConfig['key']): boolean => {
    if (key === 'total') return stageFilter === 'ALL' && slaFilter === 'ALL';
    if (key === 'late') return slaFilter === 'LATE' && stageFilter === 'ALL';
    if (key === 'atRisk') return slaFilter === 'AT_RISK' && stageFilter === 'ALL';
    if (key === 'onHold') return stageFilter === 'ON_HOLD' && slaFilter === 'ALL';
    if (key === 'delivered') return stageFilter === 'DELIVERED' && slaFilter === 'ALL';
    return false;
  };

  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    setPage(1);
  };

  return (
    <div className="bg-background min-h-screen">
      <AppHeader referenceDate={referenceDate} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Page Heading */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-neutral-100">
              Operations Dashboard
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-neutral-400">
              Monitor document order workflow stages, SLA deadlines, and holds in real time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="size-3.5" />
              New Request
            </Button>
            <Button variant="outline" size="sm" onClick={handleRefresh}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        {createdNotice ? (
          <div
            role="status"
            className="flex flex-col items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 sm:flex-row sm:items-center dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>
                Created order <span className="font-semibold">{createdNotice.reference}</span> (SLA
                due {formatIsoDate(createdNotice.dueDate)}).
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to={`/orders/${encodeURIComponent(createdNotice.id)}`}
                className="font-medium underline underline-offset-2 hover:opacity-80"
              >
                Open order
              </Link>
              <button
                type="button"
                onClick={() => setCreatedNotice(null)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Screen 1: KPI Metrics */}
        <section aria-label="Order summary metrics">
          {summaryError ? (
            <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:flex-row sm:items-center dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="size-4 shrink-0" />
                <span>{summaryError}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => void loadSummary()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {KPI_CARDS.map((card) => {
                const value = summary ? summary[card.key] : null;
                const active = isKpiActive(card.key);
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => handleKpiClick(card.key)}
                    className={cn(
                      'bg-card rounded-lg border p-4 text-left shadow-2xs transition-colors hover:bg-slate-50/70 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none dark:hover:bg-neutral-900',
                      active && card.activeClass,
                    )}
                  >
                    <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                      {card.label}
                    </p>
                    {summaryLoading ? (
                      <Skeleton className="mt-2 h-7 w-12" />
                    ) : (
                      <p
                        className={cn(
                          'mt-1.5 text-2xl font-semibold tabular-nums',
                          card.accentClass,
                        )}
                      >
                        {value ?? '—'}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Today's Focus Recommendation Engine */}
        <TodaysFocusSection
          priorities={priorities}
          loading={prioritiesLoading}
          error={prioritiesError}
          onRetry={() => void loadPriorities()}
        />

        {/* Screen 2: Order Table */}
        <section className="bg-card overflow-hidden rounded-lg border shadow-2xs">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by reference or customer..."
                aria-label="Search orders by reference or customer"
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="Filter by stage"
                value={stageFilter}
                onChange={(event) => {
                  setStageFilter(event.target.value as OrderStage | 'ALL');
                  setPage(1);
                }}
              >
                <option value="ALL">All stages</option>
                {ORDER_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {STAGE_LABELS[stage]}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by SLA status"
                value={slaFilter}
                onChange={(event) => {
                  setSlaFilter(event.target.value as SlaFilter);
                  setPage(1);
                }}
              >
                <option value="ALL">All SLA statuses</option>
                <option value="LATE">Late only</option>
                <option value="AT_RISK">At risk only</option>
              </Select>

              {hasActiveFilters ? (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="size-3.5" />
                  Clear filters
                </Button>
              ) : null}
            </div>
          </div>

          {/* Table Body */}
          {ordersError ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
              <AlertCircle className="size-8 text-red-500 dark:text-red-400" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">
                  Unable to load orders
                </p>
                <p className="text-sm text-slate-500 dark:text-neutral-400">{ordersError}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void loadOrders()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b bg-slate-50/80 text-xs font-medium tracking-wide text-slate-500 uppercase dark:bg-neutral-900/60 dark:text-neutral-400">
                    <th className="px-4 py-3">Order Reference</th>
                    <th className="px-4 py-3">Customer Name</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Current Stage</th>
                    <th className="px-4 py-3">Received Date</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={toggleSortOrder}
                        className="inline-flex items-center gap-1 uppercase hover:text-slate-900 focus-visible:underline focus-visible:outline-none dark:hover:text-neutral-100"
                      >
                        SLA Due Date
                        {sortOrder === 'asc' ? (
                          <ArrowUp className="size-3.5" />
                        ) : sortOrder === 'desc' ? (
                          <ArrowDown className="size-3.5" />
                        ) : (
                          <ArrowUpDown className="size-3.5" />
                        )}
                      </button>
                    </th>
                    <th className="px-4 py-3">Needed By</th>
                    <th className="px-4 py-3">SLA Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/80">
                  {ordersLoading ? (
                    Array.from({ length: 6 }).map((_, index) => (
                      <tr key={index}>
                        <td className="px-4 py-3.5" colSpan={9}>
                          <Skeleton className="h-5 w-full" />
                        </td>
                      </tr>
                    ))
                  ) : orders.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-16 text-center">
                        <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">
                          No matching orders found
                        </p>
                        <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
                          {hasActiveFilters
                            ? 'Try adjusting or clearing your search and filter criteria.'
                            : 'No orders are currently available in the system.'}
                        </p>
                        {hasActiveFilters ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={clearFilters}
                            className="mt-4"
                          >
                            Clear filters
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ) : (
                    orders.map((order) => (
                      <tr
                        key={order.id}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-neutral-900/70"
                      >
                        <td className="px-4 py-3 font-medium whitespace-nowrap text-slate-900 dark:text-neutral-100">
                          <Link
                            to={`/orders/${encodeURIComponent(order.id)}`}
                            className="inline-flex items-center gap-1.5 text-blue-700 hover:underline dark:text-blue-400"
                          >
                            {order.reference}
                            {order.dataQualityIssues.includes('MISSING_HOLD_REASON') ? (
                              <span title="Legacy record missing hold reason">
                                <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />
                              </span>
                            ) : null}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-900 dark:text-neutral-100">
                          {order.customerName}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-neutral-300">
                          {SERVICE_LABELS[order.service]}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StageBadge stage={order.stage} />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 tabular-nums dark:text-neutral-300">
                          {formatIsoDate(order.receivedOn)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-medium text-slate-900 tabular-nums dark:text-neutral-100">
                            {formatIsoDate(order.sla.dueDate)}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-neutral-400">
                            {formatWorkingDayDelta(
                              order.sla.workingDaysRemaining,
                              order.sla.status,
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 tabular-nums dark:text-neutral-300">
                          <span>{formatIsoDate(order.neededBy)}</span>
                          {order.sla.isNeededByTighter ? (
                            <span
                              className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-200"
                              title="Customer needed-by date is earlier than the SLA due date"
                            >
                              Tight
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <SlaStatusBadge status={order.sla.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Link
                            to={`/orders/${encodeURIComponent(order.id)}`}
                            className="inline-flex h-8 items-center justify-center rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-800 dark:hover:text-white"
                          >
                            View
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          {!ordersError ? (
            <div className="flex flex-col items-center justify-between gap-3 border-t px-4 py-3 text-xs text-slate-600 sm:flex-row dark:text-neutral-400">
              <div className="flex items-center gap-3">
                <span>
                  {total === 0
                    ? '0 orders'
                    : `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total} orders`}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Rows:</span>
                  <Select
                    aria-label="Rows per page"
                    className="h-7 px-2 text-xs"
                    value={String(pageSize)}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(1);
                    }}
                  >
                    <option value="10">10</option>
                    <option value="20">20</option>
                    <option value="50">50</option>
                  </Select>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <span className="tabular-nums">
                  Page {totalPages === 0 ? 0 : page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || ordersLoading}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  <ChevronLeft className="size-3.5" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={totalPages === 0 || page >= totalPages || ordersLoading}
                  onClick={() => setPage((prev) => prev + 1)}
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      </main>

      <CreateOrderDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onCreated={handleOrderCreated}
        referenceDate={referenceDate}
      />
    </div>
  );
}

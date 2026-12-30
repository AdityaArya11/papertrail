import { type Order, type Prisma, type PrismaClient } from '@prisma/client';
import {
  type AdvanceOrderRequest,
  type EnrichedOrderDto,
  type HoldOrderRequest,
  type OrderDetailDto,
  type OrderSortField,
  type OrdersSummaryDto,
  type OrderTransitionResponseDto,
  type PaginatedOrdersResponseDto,
  type ParsedOrderQuery,
  type PrioritiesResponseDto,
  type ResumeOrderRequest,
  type ServiceCode,
  type SortDirection,
} from '@papertrail/shared';
import { ConflictError, InternalServerError, NotFoundError } from '../common/errors';
import { type HistoryService } from '../history/history.service';
import { type PrioritizationService } from '../prioritization/prioritization.service';
import { type SlaService } from '../sla/sla.service';
import { type TrackingService } from '../tracking/tracking.service';
import { type WorkflowService, type WorkflowTransitionResult } from '../workflow/workflow.service';

export class OrdersService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly slaService: SlaService,
    private readonly workflowService: WorkflowService,
    private readonly historyService: HistoryService,
    private readonly trackingService: TrackingService,
    private readonly prioritizationService: PrioritizationService,
  ) {}

  private async loadServiceTargetMap(
    client: Prisma.TransactionClient | PrismaClient = this.prisma,
  ): Promise<Map<ServiceCode, number>> {
    const targets = await client.serviceTarget.findMany();
    return new Map(targets.map((target) => [target.serviceCode, target.targetWorkingDays]));
  }

  private resolveTargetWorkingDays(
    targetMap: Map<ServiceCode, number>,
    serviceCode: ServiceCode,
  ): number {
    const days = targetMap.get(serviceCode);
    if (days === undefined) {
      throw new InternalServerError(`Missing service target configuration for ${serviceCode}.`);
    }
    return days;
  }

  private sortOrders(
    orders: EnrichedOrderDto[],
    sortBy: OrderSortField,
    sortOrder: SortDirection,
  ): EnrichedOrderDto[] {
    const factor = sortOrder === 'asc' ? 1 : -1;

    return [...orders].sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case 'dueDate':
          comparison = a.sla.dueDate.localeCompare(b.sla.dueDate);
          break;
        case 'receivedOn':
          comparison = a.receivedOn.localeCompare(b.receivedOn);
          break;
        case 'priority':
          comparison = a.priority.score - b.priority.score;
          break;
        case 'reference':
          comparison = a.reference.localeCompare(b.reference);
          break;
      }

      if (comparison !== 0) {
        return comparison * factor;
      }

      // Deterministic tie-breaker so orders with identical dates (e.g. PT-1007 / PT-1008) stay stable.
      return a.reference.localeCompare(b.reference);
    });
  }

  async getSummary(): Promise<OrdersSummaryDto> {
    const [orders, targetMap] = await Promise.all([
      this.prisma.order.findMany(),
      this.loadServiceTargetMap(),
    ]);

    const referenceDate = this.slaService.getReferenceDate();
    let late = 0;
    let atRisk = 0;
    let onHold = 0;
    let delivered = 0;

    for (const order of orders) {
      const enriched = this.trackingService.enrichOrder(
        order,
        this.resolveTargetWorkingDays(targetMap, order.service),
        referenceDate,
      );
      if (enriched.stage === 'DELIVERED') delivered += 1;
      if (enriched.stage === 'ON_HOLD') onHold += 1;
      if (enriched.sla.isLate) late += 1;
      if (enriched.sla.isAtRisk) atRisk += 1;
    }

    const total = orders.length;
    return {
      total,
      open: total - delivered,
      late,
      atRisk,
      onHold,
      delivered,
      referenceDate,
    };
  }

  async getPriorities(limit: number): Promise<PrioritiesResponseDto> {
    const [orders, targetMap] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          stage: {
            notIn: ['DELIVERED', 'ON_HOLD'],
          },
        },
      }),
      this.loadServiceTargetMap(),
    ]);

    const referenceDate = this.slaService.getReferenceDate();
    const enriched = orders.map((order) =>
      this.trackingService.enrichOrder(
        order,
        this.resolveTargetWorkingDays(targetMap, order.service),
        referenceDate,
      ),
    );

    return this.prioritizationService.buildRecommendations(enriched, limit, referenceDate);
  }

  async listOrders(query: ParsedOrderQuery): Promise<PaginatedOrdersResponseDto> {
    const where: Prisma.OrderWhereInput = {};

    if (query.stage) {
      where.stage = query.stage;
    }

    if (query.search && query.search.length > 0) {
      where.OR = [
        { reference: { contains: query.search, mode: 'insensitive' } },
        { customerName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [orders, targetMap] = await Promise.all([
      this.prisma.order.findMany({ where }),
      this.loadServiceTargetMap(),
    ]);

    const referenceDate = this.slaService.getReferenceDate();
    let enriched = orders.map((order) =>
      this.trackingService.enrichOrder(
        order,
        this.resolveTargetWorkingDays(targetMap, order.service),
        referenceDate,
      ),
    );

    if (query.late !== undefined) {
      enriched = enriched.filter((order) => order.sla.isLate === query.late);
    }

    if (query.atRisk !== undefined) {
      enriched = enriched.filter((order) => order.sla.isAtRisk === query.atRisk);
    }

    const sorted = this.sortOrders(enriched, query.sortBy, query.sortOrder);
    const total = sorted.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);
    const offset = (query.page - 1) * query.pageSize;
    const data = sorted.slice(offset, offset + query.pageSize);

    return {
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages,
        referenceDate,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        filters: {
          stage: query.stage ?? null,
          late: query.late ?? null,
          atRisk: query.atRisk ?? null,
          search: query.search && query.search.length > 0 ? query.search : null,
        },
      },
    };
  }

  async getOrderById(id: string): Promise<OrderDetailDto> {
    const [order, targetMap] = await Promise.all([
      this.prisma.order.findUnique({ where: { id } }),
      this.loadServiceTargetMap(),
    ]);

    if (!order) {
      throw new NotFoundError(`Order ${id} was not found.`);
    }

    const history = await this.historyService.getOrderHistory(order.id);
    const enriched = this.trackingService.enrichOrder(
      order,
      this.resolveTargetWorkingDays(targetMap, order.service),
    );

    return {
      ...enriched,
      history,
      timeline: this.trackingService.buildTimeline(history),
    };
  }

  private assertOptimisticPreconditions(
    order: Order,
    input: AdvanceOrderRequest | ResumeOrderRequest,
  ): void {
    if (input.expectedStage && order.stage !== input.expectedStage) {
      throw new ConflictError(
        `Order stage conflict: expected ${input.expectedStage}, found ${order.stage}.`,
      );
    }

    if (input.expectedUpdatedAt) {
      const expectedTime = new Date(input.expectedUpdatedAt).getTime();
      if (order.updatedAt.getTime() !== expectedTime) {
        throw new ConflictError(
          'Order was modified concurrently. Reload the latest state and retry.',
        );
      }
    }
  }

  private async executeTransition(
    orderId: string,
    input: AdvanceOrderRequest | ResumeOrderRequest,
    resolveTransition: (order: Order) => WorkflowTransitionResult,
  ): Promise<OrderTransitionResponseDto> {
    const referenceDate = this.slaService.getReferenceDate();

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id: orderId } });
      if (!existing) {
        throw new NotFoundError(`Order ${orderId} was not found.`);
      }

      this.assertOptimisticPreconditions(existing, input);

      const transition = resolveTransition(existing);

      const receivedOnIso = this.slaService.formatUtcDate(existing.receivedOn);
      const effectiveStageSinceIso = referenceDate >= receivedOnIso ? referenceDate : receivedOnIso;
      const nextUpdatedAt = new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1));

      // Atomic conditional update prevents concurrent double-transitions
      const updateResult = await tx.order.updateMany({
        where: {
          id: existing.id,
          stage: existing.stage,
          heldFrom: existing.heldFrom,
          updatedAt: existing.updatedAt,
        },
        data: {
          stage: transition.toStage,
          stageSince: this.slaService.parseIsoDate(effectiveStageSinceIso),
          heldFrom: transition.heldFrom,
          holdReason: transition.holdReason,
          updatedAt: nextUpdatedAt,
        },
      });

      if (updateResult.count !== 1) {
        throw new ConflictError(
          'Order was modified concurrently. Reload the latest state and retry.',
        );
      }

      const event = await this.historyService.recordEvent(tx, {
        orderId: existing.id,
        eventType: transition.eventType,
        fromStage: transition.fromStage,
        toStage: transition.toStage,
        reason: transition.eventReason,
        actorName: input.actorName,
      });

      const updatedOrder = await tx.order.findUnique({ where: { id: existing.id } });
      if (!updatedOrder) {
        throw new InternalServerError('Updated order could not be loaded.');
      }

      const targetMap = await this.loadServiceTargetMap(tx);
      const enrichedOrder = this.trackingService.enrichOrder(
        updatedOrder,
        this.resolveTargetWorkingDays(targetMap, updatedOrder.service),
        referenceDate,
      );

      return {
        order: enrichedOrder,
        event: this.historyService.toDto(event),
      };
    });
  }

  async advanceOrder(id: string, input: AdvanceOrderRequest): Promise<OrderTransitionResponseDto> {
    return this.executeTransition(id, input, (order) =>
      this.workflowService.resolveAdvanceTransition({
        stage: order.stage,
        heldFrom: order.heldFrom,
      }),
    );
  }

  async holdOrder(id: string, input: HoldOrderRequest): Promise<OrderTransitionResponseDto> {
    return this.executeTransition(id, input, (order) =>
      this.workflowService.resolveHoldTransition(
        {
          stage: order.stage,
          heldFrom: order.heldFrom,
        },
        input.reason,
      ),
    );
  }

  async resumeOrder(id: string, input: ResumeOrderRequest): Promise<OrderTransitionResponseDto> {
    return this.executeTransition(id, input, (order) =>
      this.workflowService.resolveResumeTransition({
        stage: order.stage,
        heldFrom: order.heldFrom,
      }),
    );
  }
}

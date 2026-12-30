import { type OrderEvent, type Prisma, type PrismaClient } from '@prisma/client';
import {
  type OrderEventDto,
  type OrderEventMetadata,
  type OrderEventType,
  type OrderStage,
} from '@papertrail/shared';
import { NotFoundError } from '../common/errors';

export interface RecordOrderEventInput {
  orderId: string;
  eventType: OrderEventType;
  fromStage: OrderStage | null;
  toStage: OrderStage | null;
  reason: string | null;
  actorName: string;
  metadata?: OrderEventMetadata;
}

/**
 * Append-only audit history service.
 * Intentionally exposes no update or delete operations.
 */
export class HistoryService {
  constructor(private readonly prisma: PrismaClient) {}

  toDto(event: OrderEvent): OrderEventDto {
    const metadata =
      event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)
        ? (event.metadata as OrderEventMetadata)
        : null;

    return {
      id: event.id,
      orderId: event.orderId,
      eventType: event.eventType,
      fromStage: event.fromStage,
      toStage: event.toStage,
      reason: event.reason,
      actorName: event.actorName,
      metadata,
      createdAt: event.createdAt.toISOString(),
    };
  }

  async recordEvent(
    tx: Prisma.TransactionClient,
    input: RecordOrderEventInput,
  ): Promise<OrderEvent> {
    return tx.orderEvent.create({
      data: {
        orderId: input.orderId,
        eventType: input.eventType,
        fromStage: input.fromStage,
        toStage: input.toStage,
        reason: input.reason,
        actorName: input.actorName,
        ...(input.metadata ? { metadata: input.metadata as Prisma.InputJsonValue } : {}),
      },
    });
  }

  async getOrderHistory(orderId: string): Promise<OrderEventDto[]> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true },
    });

    if (!order) {
      throw new NotFoundError(`Order ${orderId} was not found.`);
    }

    const events = await this.prisma.orderEvent.findMany({
      where: { orderId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return events.map((event) => this.toDto(event));
  }
}

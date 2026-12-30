import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { type Prisma, PrismaClient } from '@prisma/client';
import {
  SERVICE_CODES,
  SERVICE_TARGET_WORKING_DAYS,
  referenceDateSchema,
} from '@papertrail/shared';
import { prepareSeedOrders } from './seed-utils';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const SEED_ACTOR = 'system-seed';

async function main(): Promise<void> {
  const includeExtra = process.argv.includes('--extra');
  const referenceDate = referenceDateSchema.parse(process.env.REFERENCE_DATE || undefined);
  const sampleDataPath = path.resolve(__dirname, './data/sample-orders.json');
  const baseOrders: unknown = JSON.parse(fs.readFileSync(sampleDataPath, 'utf-8'));

  if (!Array.isArray(baseOrders)) {
    throw new Error('Sample orders input must be an array');
  }
  let rawOrders: unknown[] = baseOrders;
  if (includeExtra) {
    const extraDataPath = path.resolve(__dirname, './data/extra-orders.json');
    const extraOrders: unknown = JSON.parse(fs.readFileSync(extraDataPath, 'utf-8'));
    if (!Array.isArray(extraOrders)) {
      throw new Error('Extra orders input must be an array');
    }
    rawOrders = [...rawOrders, ...extraOrders];
  }

  const preparedOrders = prepareSeedOrders(rawOrders, referenceDate);

  const orders = preparedOrders.map(({ orderData }) => orderData);
  const flaggedReferences = preparedOrders
    .filter(({ dataQualityIssues }) => dataQualityIssues.length > 0)
    .map(({ orderData, dataQualityIssues }) => ({
      reference: orderData.reference,
      issues: dataQualityIssues,
    }));
  const normalizedEmailReferences = preparedOrders
    .filter(({ emailWasNormalized }) => emailWasNormalized)
    .map(({ orderData }) => orderData.reference);

  // Allow for remote database latency without changing the API's transaction limits.
  const prisma = new PrismaClient({
    transactionOptions: { maxWait: 10_000, timeout: 30_000 },
  });

  try {
    const summary = await prisma.$transaction(async (tx) => {
      let serviceTargetsUpserted = 0;
      for (const serviceCode of SERVICE_CODES) {
        const targetWorkingDays = SERVICE_TARGET_WORKING_DAYS[serviceCode];
        await tx.serviceTarget.upsert({
          where: { serviceCode },
          update: { targetWorkingDays },
          create: { serviceCode, targetWorkingDays },
        });
        serviceTargetsUpserted += 1;
      }

      const { count: ordersCreated } = await tx.order.createMany({
        data: orders,
        skipDuplicates: true,
      });

      // Include existing sample orders that still need their creation event.
      const missingEvents = await tx.order.findMany({
        where: {
          reference: { in: orders.map(({ reference }) => reference) },
          events: { none: { eventType: 'ORDER_CREATED' } },
        },
        select: { id: true, reference: true },
      });
      const orderIds = new Map(missingEvents.map(({ reference, id }) => [reference, id]));
      const events: Prisma.OrderEventCreateManyInput[] = [];
      for (const { orderData, eventMetadata } of preparedOrders) {
        const orderId = orderIds.get(orderData.reference);
        if (!orderId) continue;
        events.push({
          orderId,
          eventType: 'ORDER_CREATED',
          toStage: orderData.stage,
          actorName: SEED_ACTOR,
          metadata: eventMetadata as Prisma.InputJsonValue,
        });
      }
      const { count: eventsCreated } = await tx.orderEvent.createMany({ data: events });

      const [totalTargets, totalOrders, totalEvents] = await Promise.all([
        tx.serviceTarget.count(),
        tx.order.count(),
        tx.orderEvent.count(),
      ]);

      return {
        referenceDate,
        serviceTargetsUpserted,
        ordersCreated,
        ordersSkippedExisting: orders.length - ordersCreated,
        eventsCreated,
        totalTargets,
        totalOrders,
        totalEvents,
        flaggedReferences,
        normalizedEmailReferences,
      };
    });

    console.log('PaperTrail seed complete:');
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('PaperTrail seed failed:', error);
  process.exit(1);
});

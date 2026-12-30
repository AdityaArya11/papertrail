import { API_BASE_PREFIX, API_ROUTES } from '@papertrail/shared';
import { type PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { errorHandler } from './common/error-handler';
import { NotFoundError } from './common/errors';
import { HistoryService } from './history/history.service';
import { openApiSpec } from './openapi';
import { OrdersService } from './orders/orders.service';
import { PrioritizationService } from './prioritization/prioritization.service';
import { createHealthRouter } from './routes/health.routes';
import { createOrdersRouter } from './routes/orders.routes';
import { createTrackingRouter } from './routes/tracking.routes';
import { SlaService } from './sla/sla.service';
import { TrackingService } from './tracking/tracking.service';
import { WorkflowService } from './workflow/workflow.service';

export interface CreateAppOptions {
  prisma: PrismaClient;
  referenceDate: string;
  corsOrigin: string;
}

export function createApp(options: CreateAppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    cors({
      origin: options.corsOrigin.split(',').map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json());

  const slaService = new SlaService(options.referenceDate);
  const workflowService = new WorkflowService();
  const prioritizationService = new PrioritizationService();
  const historyService = new HistoryService(options.prisma);
  const trackingService = new TrackingService(
    options.prisma,
    slaService,
    prioritizationService,
    workflowService,
  );
  const ordersService = new OrdersService(
    options.prisma,
    slaService,
    workflowService,
    historyService,
    trackingService,
    prioritizationService,
  );

  app.use(
    `${API_BASE_PREFIX}${API_ROUTES.health}`,
    createHealthRouter(options.prisma, options.referenceDate),
  );
  app.use(
    `${API_BASE_PREFIX}${API_ROUTES.orders}`,
    createOrdersRouter(ordersService, historyService),
  );
  app.use(
    `${API_BASE_PREFIX}${API_ROUTES.trackingLookup.replace('/lookup', '')}`,
    createTrackingRouter(trackingService, ordersService),
  );

  app.get(`${API_BASE_PREFIX}${API_ROUTES.docsJson}`, (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use(`${API_BASE_PREFIX}${API_ROUTES.docs}`, swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use((_req, _res, next) => {
    next(new NotFoundError('Route not found'));
  });

  app.use(errorHandler);

  return app;
}

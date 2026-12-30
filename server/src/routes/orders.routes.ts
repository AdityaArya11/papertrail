import {
  advanceOrderSchema,
  createOrderSchema,
  holdOrderSchema,
  orderIdParamSchema,
  orderQuerySchema,
  prioritiesQuerySchema,
  resumeOrderSchema,
} from '@papertrail/shared';
import { Router } from 'express';
import { parseWithSchema } from '../common/validate';
import { type HistoryService } from '../history/history.service';
import { type OrdersService } from '../orders/orders.service';

export function createOrdersRouter(
  ordersService: OrdersService,
  historyService: HistoryService,
): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const query = parseWithSchema(orderQuerySchema, req.query);
    const result = await ordersService.listOrders(query);
    res.status(200).json(result);
  });

  router.post('/', async (req, res) => {
    const body = parseWithSchema(createOrderSchema, req.body);
    const result = await ordersService.createOrder(body, { source: 'operations-dashboard' });
    res.status(201).json(result);
  });

  // Register static paths before /:id so Express never treats them as IDs
  router.get('/summary', async (_req, res) => {
    const summary = await ordersService.getSummary();
    res.status(200).json(summary);
  });

  router.get('/priorities', async (req, res) => {
    const query = parseWithSchema(prioritiesQuerySchema, req.query);
    const priorities = await ordersService.getPriorities(query.limit);
    res.status(200).json(priorities);
  });

  router.get('/:id', async (req, res) => {
    const { id } = parseWithSchema(orderIdParamSchema, req.params);
    const detail = await ordersService.getOrderById(id);
    res.status(200).json(detail);
  });

  router.post('/:id/advance', async (req, res) => {
    const { id } = parseWithSchema(orderIdParamSchema, req.params);
    const body = parseWithSchema(advanceOrderSchema, req.body);
    const result = await ordersService.advanceOrder(id, body);
    res.status(200).json(result);
  });

  router.post('/:id/hold', async (req, res) => {
    const { id } = parseWithSchema(orderIdParamSchema, req.params);
    const body = parseWithSchema(holdOrderSchema, req.body);
    const result = await ordersService.holdOrder(id, body);
    res.status(200).json(result);
  });

  router.post('/:id/resume', async (req, res) => {
    const { id } = parseWithSchema(orderIdParamSchema, req.params);
    const body = parseWithSchema(resumeOrderSchema, req.body);
    const result = await ordersService.resumeOrder(id, body);
    res.status(200).json(result);
  });

  router.get('/:id/history', async (req, res) => {
    const { id } = parseWithSchema(orderIdParamSchema, req.params);
    const history = await historyService.getOrderHistory(id);
    res.status(200).json(history);
  });

  return router;
}

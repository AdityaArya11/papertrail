import { createOrderRequestSchema, trackingLookupSchema } from '@papertrail/shared';
import { Router } from 'express';
import { parseWithSchema } from '../common/validate';
import { type OrdersService } from '../orders/orders.service';
import { type TrackingService } from '../tracking/tracking.service';

export function createTrackingRouter(
  trackingService: TrackingService,
  ordersService: OrdersService,
): Router {
  const router = Router();

  router.post('/lookup', async (req, res) => {
    const body = parseWithSchema(trackingLookupSchema, req.body);
    const result = await trackingService.lookupOrderForCustomer(body.reference, body.email);
    res.status(200).json(result);
  });

  router.post('/requests', async (req, res) => {
    const body = parseWithSchema(createOrderRequestSchema, req.body);
    const created = await ordersService.createOrder(
      {
        ...body,
        actorName: 'Customer Portal',
      },
      { source: 'customer-portal' },
    );
    res.status(201).json(trackingService.toCustomerOrderReceipt(created.order));
  });

  return router;
}

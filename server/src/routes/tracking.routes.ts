import { trackingLookupSchema } from '@papertrail/shared';
import { Router } from 'express';
import { parseWithSchema } from '../common/validate';
import { type TrackingService } from '../tracking/tracking.service';

export function createTrackingRouter(trackingService: TrackingService): Router {
  const router = Router();

  router.post('/lookup', async (req, res) => {
    const body = parseWithSchema(trackingLookupSchema, req.body);
    const result = await trackingService.lookupOrderForCustomer(body.reference, body.email);
    res.status(200).json(result);
  });

  return router;
}

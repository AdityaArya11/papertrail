import {
  ORDER_SORT_FIELDS,
  ORDER_STAGES,
  SERVICE_CODES,
  SORT_DIRECTIONS,
} from '@papertrail/shared';

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'PaperTrail API',
    description: 'Document Order Management and Tracking System REST API',
    version: '1.0.0',
  },
  servers: [{ url: '/api' }],
  tags: [
    { name: 'health', description: 'Service and database health' },
    { name: 'orders', description: 'Internal order management and workflow endpoints' },
    { name: 'tracking', description: 'Public customer-safe tracking lookup' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['health'],
        summary: 'Check API and PostgreSQL connectivity',
        responses: {
          '200': { description: 'Database connected' },
          '503': { description: 'Database unavailable' },
        },
      },
    },
    '/orders/summary': {
      get: {
        tags: ['orders'],
        summary: 'Get operational KPI counts derived from live order and SLA data',
        responses: { '200': { description: 'Dashboard KPI summary' } },
      },
    },
    '/orders/priorities': {
      get: {
        tags: ['orders'],
        summary: "Get deterministic 'Today's Focus' priority recommendations",
        parameters: [
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
          },
        ],
        responses: {
          '200': { description: 'Ranked actionable orders with reasons and limitations' },
          '400': { description: 'Invalid limit parameter' },
        },
      },
    },
    '/orders': {
      get: {
        tags: ['orders'],
        summary: 'List orders with filtering, search, SLA classification, sorting, and pagination',
        parameters: [
          { name: 'stage', in: 'query', schema: { type: 'string', enum: [...ORDER_STAGES] } },
          { name: 'late', in: 'query', schema: { type: 'boolean' } },
          { name: 'atRisk', in: 'query', schema: { type: 'boolean' } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          {
            name: 'sortBy',
            in: 'query',
            schema: { type: 'string', enum: [...ORDER_SORT_FIELDS], default: 'dueDate' },
          },
          {
            name: 'sortOrder',
            in: 'query',
            schema: { type: 'string', enum: [...SORT_DIRECTIONS], default: 'asc' },
          },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          {
            name: 'pageSize',
            in: 'query',
            schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
          },
        ],
        responses: {
          '200': { description: 'Paginated enriched orders' },
          '400': { description: 'Invalid query parameters' },
        },
      },
      post: {
        tags: ['orders'],
        summary: 'Create a new document order request and record ORDER_CREATED atomically',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerName', 'email', 'service'],
                properties: {
                  customerName: { type: 'string', example: 'Maya Lin' },
                  email: { type: 'string', format: 'email', example: 'maya.lin@example.com' },
                  service: { type: 'string', enum: [...SERVICE_CODES] },
                  neededBy: { type: 'string', format: 'date', nullable: true },
                  actorName: { type: 'string', example: 'Elena Ross' },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Order created and ORDER_CREATED audit event recorded' },
          '400': { description: 'Invalid input or neededBy earlier than received date' },
          '409': { description: 'Concurrent reference allocation conflict' },
        },
      },
    },
    '/orders/{id}': {
      get: {
        tags: ['orders'],
        summary: 'Get a single order with SLA classification, history, and timeline',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Detailed order view' },
          '404': { description: 'Order not found' },
        },
      },
    },
    '/orders/{id}/advance': {
      post: {
        tags: ['orders'],
        summary: 'Advance an order to its immediate next workflow stage',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['actorName'],
                properties: {
                  actorName: { type: 'string', example: 'Elena Ross' },
                  expectedStage: { type: 'string', enum: [...ORDER_STAGES] },
                  expectedUpdatedAt: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Order advanced and event recorded atomically' },
          '400': { description: 'Invalid input or disallowed transition' },
          '404': { description: 'Order not found' },
          '409': { description: 'Concurrent update conflict' },
        },
      },
    },
    '/orders/{id}/hold': {
      post: {
        tags: ['orders'],
        summary: 'Place an active order ON_HOLD with a mandatory reason',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['actorName', 'reason'],
                properties: {
                  actorName: { type: 'string', example: 'Ops User' },
                  reason: { type: 'string', example: 'Proof of address scan unreadable' },
                  expectedStage: { type: 'string', enum: [...ORDER_STAGES] },
                  expectedUpdatedAt: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Order placed ON_HOLD and event recorded atomically' },
          '400': { description: 'Missing reason, invalid input, or disallowed transition' },
          '404': { description: 'Order not found' },
          '409': { description: 'Concurrent update conflict' },
        },
      },
    },
    '/orders/{id}/resume': {
      post: {
        tags: ['orders'],
        summary: 'Resume an ON_HOLD order back to its previous heldFrom stage',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['actorName'],
                properties: {
                  actorName: { type: 'string', example: 'Ops Manager' },
                  expectedStage: { type: 'string', enum: [...ORDER_STAGES] },
                  expectedUpdatedAt: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Order resumed and event recorded atomically' },
          '400': { description: 'Order is not ON_HOLD or missing valid heldFrom' },
          '404': { description: 'Order not found' },
          '409': { description: 'Concurrent update conflict' },
        },
      },
    },
    '/orders/{id}/history': {
      get: {
        tags: ['orders'],
        summary: 'Get chronological append-only audit history for an order',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Chronological list of order events' },
          '404': { description: 'Order not found' },
        },
      },
    },
    '/tracking/lookup': {
      post: {
        tags: ['tracking'],
        summary: 'Public customer order tracking lookup',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reference', 'email'],
                properties: {
                  reference: { type: 'string', example: 'PT-1001' },
                  email: { type: 'string', format: 'email', example: 'asha.menon@example.com' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Customer-safe order status projection' },
          '400': { description: 'Invalid reference or email format' },
          '404': { description: 'Generic not-found error when reference and email do not match' },
        },
      },
    },
    '/tracking/requests': {
      post: {
        tags: ['tracking'],
        summary: 'Submit a public customer document order request',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customerName', 'email', 'service'],
                properties: {
                  customerName: { type: 'string', example: 'Maya Lin' },
                  email: { type: 'string', format: 'email', example: 'maya.lin@example.com' },
                  service: { type: 'string', enum: [...SERVICE_CODES] },
                  neededBy: { type: 'string', format: 'date', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Customer-safe confirmation receipt with generated reference' },
          '400': { description: 'Invalid request fields or neededBy earlier than received date' },
          '409': { description: 'Concurrent reference allocation conflict' },
        },
      },
    },
  },
} as const;

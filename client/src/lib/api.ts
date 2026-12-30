import {
  API_ROUTES,
  type AdvanceOrderRequest,
  type ApiErrorResponse,
  type CreateOrderInput,
  type CreateOrderRequestInput,
  type CustomerOrderRequestReceiptDto,
  type CustomerTrackingResponseDto,
  type HealthResponse,
  type HoldOrderRequest,
  type OrderDetailDto,
  type OrderEventDto,
  type OrderQueryRequest,
  type OrdersSummaryDto,
  type OrderTransitionResponseDto,
  type PaginatedOrdersResponseDto,
  type PrioritiesResponseDto,
  type ResumeOrderRequest,
  type TrackingLookupRequest,
} from '@papertrail/shared';
import { appConfig } from './config';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body: ApiErrorResponse | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function buildQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    const str = String(value).trim();
    if (str.length === 0) continue;
    searchParams.set(key, str);
  }
  const encoded = searchParams.toString();
  return encoded ? `?${encoded}` : '';
}

async function requestJson<TResponse>(route: string, init?: RequestInit): Promise<TResponse> {
  const url = `${appConfig.apiUrl}${route}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the PaperTrail API. Please confirm the server is running.',
    );
  }

  if (!response.ok) {
    let errorBody: ApiErrorResponse | null = null;
    let message = 'The request could not be completed. Please try again.';

    try {
      const parsed = (await response.json()) as ApiErrorResponse;
      errorBody = parsed;
      if (Array.isArray(parsed.message) && parsed.message.length > 0) {
        message = parsed.message.join('. ');
      } else if (typeof parsed.message === 'string' && parsed.message.trim().length > 0) {
        message = parsed.message;
      }
    } catch {
      // Keep sanitized fallback message
    }

    throw new ApiError(response.status, message, errorBody);
  }

  return (await response.json()) as TResponse;
}

export const apiClient = {
  get<TResponse>(route: string): Promise<TResponse> {
    return requestJson<TResponse>(route, { method: 'GET' });
  },
  post<TRequest, TResponse>(route: string, body: TRequest): Promise<TResponse> {
    return requestJson<TResponse>(route, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};

export const healthApi = {
  check(): Promise<HealthResponse> {
    return apiClient.get<HealthResponse>(API_ROUTES.health);
  },
};

export const ordersApi = {
  summary(): Promise<OrdersSummaryDto> {
    return apiClient.get<OrdersSummaryDto>(API_ROUTES.orderSummary);
  },
  priorities(limit = 10): Promise<PrioritiesResponseDto> {
    return apiClient.get<PrioritiesResponseDto>(
      `${API_ROUTES.orderPriorities}${buildQueryString({ limit })}`,
    );
  },
  list(params: OrderQueryRequest): Promise<PaginatedOrdersResponseDto> {
    return apiClient.get<PaginatedOrdersResponseDto>(
      `${API_ROUTES.orders}${buildQueryString({
        stage: params.stage,
        late: params.late,
        atRisk: params.atRisk,
        search: params.search,
        sortBy: params.sortBy,
        sortOrder: params.sortOrder,
        page: params.page,
        pageSize: params.pageSize,
      })}`,
    );
  },
  getById(id: string): Promise<OrderDetailDto> {
    return apiClient.get<OrderDetailDto>(API_ROUTES.orderById(id));
  },
  history(id: string): Promise<OrderEventDto[]> {
    return apiClient.get<OrderEventDto[]>(API_ROUTES.orderHistory(id));
  },
  create(payload: CreateOrderInput): Promise<OrderTransitionResponseDto> {
    return apiClient.post<CreateOrderInput, OrderTransitionResponseDto>(API_ROUTES.orders, payload);
  },
  advance(id: string, payload: AdvanceOrderRequest): Promise<OrderTransitionResponseDto> {
    return apiClient.post<AdvanceOrderRequest, OrderTransitionResponseDto>(
      API_ROUTES.orderAdvance(id),
      payload,
    );
  },
  hold(id: string, payload: HoldOrderRequest): Promise<OrderTransitionResponseDto> {
    return apiClient.post<HoldOrderRequest, OrderTransitionResponseDto>(
      API_ROUTES.orderHold(id),
      payload,
    );
  },
  resume(id: string, payload: ResumeOrderRequest): Promise<OrderTransitionResponseDto> {
    return apiClient.post<ResumeOrderRequest, OrderTransitionResponseDto>(
      API_ROUTES.orderResume(id),
      payload,
    );
  },
};

export const trackingApi = {
  lookup(payload: TrackingLookupRequest): Promise<CustomerTrackingResponseDto> {
    return apiClient.post<TrackingLookupRequest, CustomerTrackingResponseDto>(
      API_ROUTES.trackingLookup,
      payload,
    );
  },
  requestDocument(payload: CreateOrderRequestInput): Promise<CustomerOrderRequestReceiptDto> {
    return apiClient.post<CreateOrderRequestInput, CustomerOrderRequestReceiptDto>(
      API_ROUTES.trackingRequest,
      payload,
    );
  },
};

// Convenience named exports used by UI components
export const fetchOrdersSummary = ordersApi.summary;
export const fetchOrderPriorities = ordersApi.priorities;
export const fetchOrders = ordersApi.list;
export const fetchOrderDetail = ordersApi.getById;
export const createOrder = ordersApi.create;
export const advanceOrder = ordersApi.advance;
export const holdOrder = ordersApi.hold;
export const resumeOrder = ordersApi.resume;
export const lookupCustomerTracking = trackingApi.lookup;
export const createCustomerOrderRequest = trackingApi.requestDocument;

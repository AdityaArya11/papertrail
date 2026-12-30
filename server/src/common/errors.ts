export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly error: string,
    message: string | string[],
  ) {
    super(Array.isArray(message) ? message.join('. ') : message);
    this.name = 'HttpError';
    this.messages = message;
  }

  public readonly messages: string | string[];
}

export class BadRequestError extends HttpError {
  constructor(message: string | string[]) {
    super(400, 'Bad Request', message);
  }
}

export class NotFoundError extends HttpError {
  constructor(message: string) {
    super(404, 'Not Found', message);
  }
}

export class ConflictError extends HttpError {
  constructor(message: string) {
    super(409, 'Conflict', message);
  }
}

export class ServiceUnavailableError extends HttpError {
  constructor(message: string) {
    super(503, 'Service Unavailable', message);
  }
}

export class InternalServerError extends HttpError {
  constructor(message = 'An unexpected error occurred') {
    super(500, 'Internal Server Error', message);
  }
}

import { type ApiErrorResponse } from '@papertrail/shared';
import { Prisma } from '@prisma/client';
import { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from './errors';
import { transientConnectionCode } from '../prisma/connection-error';

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next): void => {
  let statusCode = 500;
  let error = 'Internal Server Error';
  let message: string | string[] = 'An unexpected error occurred';

  const transientCode = transientConnectionCode(err);
  if (err instanceof HttpError) {
    statusCode = err.statusCode;
    error = err.error;
    message = err.messages;
  } else if (transientCode) {
    statusCode = 503;
    error = 'Service Unavailable';
    message = 'Database connection is temporarily unavailable. Please retry.';
    console.warn(`[ErrorHandler] Transient Prisma connectivity error ${transientCode}`);
  } else if (err instanceof ZodError) {
    statusCode = 400;
    error = 'Bad Request';
    message = err.issues.map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    });
  } else if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    statusCode = 400;
    error = 'Bad Request';
    message = 'Invalid JSON request body';
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      statusCode = 409;
      error = 'Conflict';
      message = 'A record with the provided unique value already exists';
    } else if (err.code === 'P2025') {
      statusCode = 404;
      error = 'Not Found';
      message = 'Requested record was not found';
    } else if (err.code === 'P2003') {
      statusCode = 409;
      error = 'Conflict';
      message = 'Operation violates a relational constraint';
    } else {
      console.error(`[ErrorHandler] Prisma error ${err.code}: ${err.message}`);
    }
  } else if (err instanceof Error) {
    console.error(`[ErrorHandler] Unhandled error: ${err.message}`, err.stack);
  } else {
    console.error(`[ErrorHandler] Unhandled non-error exception: ${String(err)}`);
  }

  const body: ApiErrorResponse = {
    statusCode,
    error,
    message,
    path: req.originalUrl || req.url,
    timestamp: new Date().toISOString(),
  };

  res.status(statusCode).json(body);
};

/**
 * Centralized error handler middleware.
 *
 * This is the single place where ALL errors are translated into HTTP responses.
 * Every thrown error in controllers/services eventually lands here via Express's
 * error pipeline (next(err)).
 *
 * Error types handled:
 *   - AppError: operational errors (404, 400, 409...) → clean JSON response
 *   - ZodError: validation failures → 422 with field-level error details
 *   - Prisma errors: database constraint violations → 409 or 400
 *   - Unexpected errors: → 500 (no internal details leaked to client)
 */

import { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { AppError } from '../utils/AppError';
import { sendError } from '../utils/response';
import { logger } from '../utils/logger';

// ─── Prisma error code → HTTP status mapping ──────────────────────────────────

function handlePrismaError(
  err: Prisma.PrismaClientKnownRequestError,
): { status: number; message: string } {
  switch (err.code) {
    case 'P2002':
      // Unique constraint violation
      return { status: 409, message: 'A record with that value already exists' };
    case 'P2025':
      // Record not found (e.g., update/delete on non-existent ID)
      return { status: 404, message: 'Record not found' };
    case 'P2003':
      // Foreign key constraint violation
      return { status: 400, message: 'Related record not found' };
    default:
      return { status: 500, message: 'Database error' };
  }
}

// ─── Main error handler ───────────────────────────────────────────────────────

export const errorHandler: ErrorRequestHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  // 1. Operational application error
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.message);
    return;
  }

  // 2. Zod validation error
  if (err instanceof ZodError) {
    const errors = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    sendError(res, 422, 'Validation failed', errors);
    return;
  }

  // 3. Prisma known request error
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const { status, message } = handlePrismaError(err);
    sendError(res, status, message);
    return;
  }

  // 4. Unknown / programmer error — log full details, return generic 500
  logger.error({ err }, 'Unhandled error');
  sendError(res, 500, 'An unexpected error occurred');
};

/**
 * Standardized HTTP response helpers.
 *
 * All API responses follow the same envelope shape so clients have a
 * predictable contract:
 *
 *   Success:  { success: true, data: {...} }
 *   Error:    { success: false, message: "...", errors?: [...] }
 */

import { Response } from 'express';

// ─── Success ──────────────────────────────────────────────────────────────────

interface SuccessResponse<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Record<string, unknown>,
): void {
  const body: SuccessResponse<T> = { success: true, data };
  if (meta) body.meta = meta;
  res.status(statusCode).json(body);
}

// ─── Error ────────────────────────────────────────────────────────────────────

interface ErrorResponse {
  success: false;
  message: string;
  errors?: unknown[];
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  errors?: unknown[],
): void {
  const body: ErrorResponse = { success: false, message };
  if (errors?.length) body.errors = errors;
  res.status(statusCode).json(body);
}

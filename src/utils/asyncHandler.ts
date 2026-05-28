/**
 * Async route handler wrapper.
 *
 * Wraps an async Express handler so that any rejected promise or thrown error
 * is forwarded to Express's next() error pipeline — rather than causing an
 * unhandled promise rejection crash.
 *
 * Without this wrapper, you'd need try/catch in every async controller method.
 *
 * Usage:
 *   router.get('/leads', asyncHandler(leadController.getLeads));
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';

type AsyncRequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<unknown>;

export function asyncHandler(fn: AsyncRequestHandler): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

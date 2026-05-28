/**
 * Generic Zod validation middleware factory.
 *
 * Creates an Express middleware that validates a specific part of the request
 * (body, query, or params) against a provided Zod schema.
 *
 * On success: attaches the parsed (and possibly transformed) data back to the
 * request object and calls next().
 *
 * On failure: throws a ZodError which is caught by the centralized error
 * handler and translated to a 422 response.
 *
 * Usage:
 *   router.post('/leads', validate(createLeadSchema, 'body'), leadController.createLead)
 *   router.get('/leads', validate(listLeadsQuerySchema, 'query'), leadController.getLeads)
 */

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';

type RequestPart = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, part: RequestPart = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    // parse() throws ZodError on failure — caught by errorHandler
    const parsed = schema.parse(req[part]);

    // Overwrite with parsed data so transforms (e.g., string → number) take effect
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (req as any)[part] = parsed;

    next();
  };
}

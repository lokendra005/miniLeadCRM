/**
 * Lead validation schemas using Zod.
 *
 * Central location for all input validation — used by the `validate` middleware
 * to guard every endpoint before it reaches the service/controller layer.
 *
 * Zod is chosen because:
 *   - TypeScript-first: inferred types match runtime validation exactly
 *   - Composable: schemas are built from smaller pieces (e.g., updateLeadSchema
 *     is createLeadSchema made fully optional)
 *   - Readable: clear error messages, easy to extend
 */

import { z } from 'zod';
import { LeadStatus } from '@prisma/client';

// ─── Reusable field definitions ───────────────────────────────────────────────

const nameField = z.string().min(1, 'Name is required').max(255);
const emailField = z.string().email('Must be a valid email address').max(255);
const phoneField = z.string().max(50).optional();
const sourceField = z.string().max(255).optional();
const statusField = z.nativeEnum(LeadStatus, {
  errorMap: () => ({
    message: `Status must be one of: ${Object.values(LeadStatus).join(', ')}`,
  }),
});

// ─── Schemas ─────────────────────────────────────────────────────────────────

/** POST /leads — create a new lead */
export const createLeadSchema = z.object({
  name: nameField,
  email: emailField,
  phone: phoneField,
  status: statusField.optional().default(LeadStatus.NEW),
  source: sourceField,
});

/** PUT /leads/:id — update lead fields (status excluded — use PATCH /status) */
export const updateLeadSchema = z
  .object({
    name: nameField.optional(),
    email: emailField.optional(),
    phone: phoneField,
    source: sourceField,
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: 'Request body must contain at least one field to update' },
  );

/** PATCH /leads/:id/status — transition lead status */
export const statusTransitionSchema = z.object({
  status: statusField,
});

/** GET /leads — query parameters for filtering + pagination */
export const listLeadsQuerySchema = z.object({
  status: statusField.optional(),
  email: z.string().email().optional(),
  name: z.string().max(255).optional(),
  page: z
    .string()
    .optional()
    .default('1')
    .transform(Number)
    .pipe(z.number().int().positive()),
  limit: z
    .string()
    .optional()
    .default('20')
    .transform(Number)
    .pipe(z.number().int().min(1).max(100)),
});

/** POST /leads/bulk — bulk create */
export const bulkCreateSchema = z.object({
  leads: z
    .array(createLeadSchema)
    .min(1, 'Provide at least one lead')
    .max(100, 'Bulk operations are limited to 100 records per request'),
});

/** PUT /leads/bulk — bulk update */
export const bulkUpdateSchema = z.object({
  leads: z
    .array(
      z
        .object({
          id: z.string().uuid('Each lead ID must be a valid UUID'),
        })
        .merge(updateLeadSchema.innerType()),
    )
    .min(1, 'Provide at least one lead')
    .max(100, 'Bulk operations are limited to 100 records per request'),
});

// ─── Inferred TypeScript Types ────────────────────────────────────────────────

export type CreateLeadDto = z.infer<typeof createLeadSchema>;
export type UpdateLeadDto = z.infer<typeof updateLeadSchema>;
export type StatusTransitionDto = z.infer<typeof statusTransitionSchema>;
export type ListLeadsQuery = z.infer<typeof listLeadsQuerySchema>;
export type BulkCreateDto = z.infer<typeof bulkCreateSchema>;
export type BulkUpdateDto = z.infer<typeof bulkUpdateSchema>;

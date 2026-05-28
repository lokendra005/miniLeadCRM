/**
 * Lead routes — all endpoints for the /leads resource.
 *
 * Route order matters:
 *   /leads/bulk must come BEFORE /leads/:id to avoid Express treating
 *   "bulk" as an :id parameter.
 *
 * Each route composes:
 *   1. validate() middleware — Zod schema guard
 *   2. asyncHandler() wrapper — forwards async errors to error handler
 *   3. controller method — thin HTTP adapter
 *
 * ┌─────────────────────────────┬─────────────────────────────────────────────┐
 * │ Endpoint                    │ Description                                 │
 * ├─────────────────────────────┼─────────────────────────────────────────────┤
 * │ POST   /leads               │ Create a new lead                           │
 * │ GET    /leads               │ List leads (filter + paginate)              │
 * │ POST   /leads/bulk          │ Bulk create leads (partial success)         │
 * │ PUT    /leads/bulk          │ Bulk update leads (partial success)         │
 * │ GET    /leads/:id           │ Get a single lead                           │
 * │ PUT    /leads/:id           │ Update lead fields (NOT status)             │
 * │ DELETE /leads/:id           │ Delete a lead                               │
 * │ PATCH  /leads/:id/status    │ Transition lead status (state machine)      │
 * └─────────────────────────────┴─────────────────────────────────────────────┘
 */

import { Router } from 'express';
import { leadController } from '../controllers/lead.controller';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import {
  createLeadSchema,
  updateLeadSchema,
  statusTransitionSchema,
  listLeadsQuerySchema,
  bulkCreateSchema,
  bulkUpdateSchema,
} from '../validators/lead.validator';

const router = Router();

// ─── Collection routes ────────────────────────────────────────────────────────

/**
 * @openapi
 * /leads:
 *   post:
 *     summary: Create a new lead
 *     tags: [Leads]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *             properties:
 *               name:
 *                 type: string
 *                 example: Alice Johnson
 *               email:
 *                 type: string
 *                 format: email
 *                 example: alice@example.com
 *               phone:
 *                 type: string
 *                 nullable: true
 *                 example: "+1-555-0101"
 *               source:
 *                 type: string
 *                 nullable: true
 *                 example: Website
 *               status:
 *                 type: string
 *                 enum: [NEW, CONTACTED, QUALIFIED, CONVERTED, LOST]
 *                 default: NEW
 *                 example: NEW
 *     responses:
 *       201:
 *         description: Lead created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/Lead'
 *       400:
 *         description: Validation failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Email already exists
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post(
  '/',
  validate(createLeadSchema, 'body'),
  asyncHandler(leadController.createLead.bind(leadController)),
);

/**
 * @openapi
 * /leads:
 *   get:
 *     summary: List leads with pagination and filtering
 *     tags: [Leads]
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [NEW, CONTACTED, QUALIFIED, CONVERTED, LOST]
 *         description: Filter by exact status
 *       - in: query
 *         name: email
 *         schema:
 *           type: string
 *         description: Filter by exact email
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *         description: Case-insensitive partial name search
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Page size
 *     responses:
 *       200:
 *         description: Paginated list of leads
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Lead'
 *                 meta:
 *                   type: object
 *                   properties:
 *                     total:
 *                       type: integer
 *                       example: 100
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 20
 *                     totalPages:
 *                       type: integer
 *                       example: 5
 *       422:
 *         description: Invalid query parameters
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get(
  '/',
  validate(listLeadsQuerySchema, 'query'),
  asyncHandler(leadController.getLeads.bind(leadController)),
);

// ─── Bulk routes (must come before /:id) ─────────────────────────────────────

/**
 * @openapi
 * /leads/bulk:
 *   post:
 *     summary: Bulk create leads (partial success support)
 *     tags: [Bulk]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - leads
 *             properties:
 *               leads:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - name
 *                     - email
 *                   properties:
 *                     name:
 *                       type: string
 *                       example: Bulk User
 *                     email:
 *                       type: string
 *                       format: email
 *                       example: bulk@example.com
 *                     phone:
 *                       type: string
 *                       example: "+1-555-9999"
 *                     source:
 *                       type: string
 *                       example: LinkedIn
 *                     status:
 *                       type: string
 *                       enum: [NEW, CONTACTED, QUALIFIED, CONVERTED, LOST]
 *                       default: NEW
 *     responses:
 *       200:
 *         description: Bulk operation results with per-record success/failure info
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BulkResult'
 */
router.post(
  '/bulk',
  validate(bulkCreateSchema, 'body'),
  asyncHandler(leadController.bulkCreate.bind(leadController)),
);

/**
 * @openapi
 * /leads/bulk:
 *   put:
 *     summary: Bulk update leads (partial success support)
 *     tags: [Bulk]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - leads
 *             properties:
 *               leads:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required:
 *                     - id
 *                   properties:
 *                     id:
 *                       type: string
 *                       format: uuid
 *                       example: 550e8400-e29b-41d4-a716-446655440000
 *                     name:
 *                       type: string
 *                       example: Bulk Updated
 *                     email:
 *                       type: string
 *                       format: email
 *                       example: updated@example.com
 *                     phone:
 *                       type: string
 *                       example: "+1-555-1111"
 *                     source:
 *                       type: string
 *                       example: Email Campaign
 *     responses:
 *       200:
 *         description: Bulk operation results with per-record success/failure info
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BulkResult'
 */
router.put(
  '/bulk',
  validate(bulkUpdateSchema, 'body'),
  asyncHandler(leadController.bulkUpdate.bind(leadController)),
);

// ─── Individual lead routes ───────────────────────────────────────────────────

/**
 * @openapi
 * /leads/{id}:
 *   get:
 *     summary: Get a single lead by ID
 *     tags: [Leads]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique lead UUID
 *     responses:
 *       200:
 *         description: Lead details (cache-first read)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/Lead'
 *       404:
 *         description: Lead not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get(
  '/:id',
  asyncHandler(leadController.getLeadById.bind(leadController)),
);

/**
 * @openapi
 * /leads/{id}:
 *   put:
 *     summary: Update generic fields of a lead (status excluded)
 *     tags: [Leads]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique lead UUID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: Alice Updated
 *               email:
 *                 type: string
 *                 format: email
 *                 example: alice.new@example.com
 *               phone:
 *                 type: string
 *                 example: "+1-555-0202"
 *               source:
 *                 type: string
 *                 example: Cold Referral
 *     responses:
 *       200:
 *         description: Lead updated successfully (cache invalidated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/Lead'
 *       400:
 *         description: Invalid input / empty request body
 *       404:
 *         description: Lead not found
 *       409:
 *         description: Email conflict with another lead
 */
router.put(
  '/:id',
  validate(updateLeadSchema, 'body'),
  asyncHandler(leadController.updateLead.bind(leadController)),
);

/**
 * @openapi
 * /leads/{id}:
 *   delete:
 *     summary: Delete a lead by ID
 *     tags: [Leads]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique lead UUID
 *     responses:
 *       200:
 *         description: Lead deleted successfully (cache invalidated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     message:
 *                       type: string
 *                       example: Lead deleted successfully
 *       404:
 *         description: Lead not found
 */
router.delete(
  '/:id',
  asyncHandler(leadController.deleteLead.bind(leadController)),
);

// ─── Status transition (dedicated endpoint) ───────────────────────────────────

/**
 * @openapi
 * /leads/{id}/status:
 *   patch:
 *     summary: Transition lead status under state machine rules
 *     tags: [Leads]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique lead UUID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [NEW, CONTACTED, QUALIFIED, CONVERTED, LOST]
 *                 example: CONTACTED
 *     responses:
 *       200:
 *         description: Status transitioned successfully (cache invalidated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   allOf:
 *                     - $ref: '#/components/schemas/Lead'
 *                     - type: object
 *                       properties:
 *                         nextAllowedTransitions:
 *                           type: array
 *                           items:
 *                             type: string
 *                           example: [QUALIFIED, LOST]
 *       400:
 *         description: Invalid status transition (state machine violation)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Lead not found
 */
router.patch(
  '/:id/status',
  validate(statusTransitionSchema, 'body'),
  asyncHandler(leadController.transitionStatus.bind(leadController)),
);

export default router;

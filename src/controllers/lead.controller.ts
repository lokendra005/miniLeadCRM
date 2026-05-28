/**
 * Lead controller — HTTP adapter layer.
 *
 * Responsibilities (and ONLY these):
 *   1. Parse validated request data (req.body, req.params, req.query)
 *   2. Delegate to the service layer
 *   3. Format and send the HTTP response
 *
 * No business logic lives here — that belongs in LeadService.
 * Validation is handled upstream by the `validate` middleware.
 */

import { Request, Response } from 'express';
import { leadService } from '../services/lead.service';
import { sendSuccess } from '../utils/response';
import {
  CreateLeadDto,
  UpdateLeadDto,
  StatusTransitionDto,
  ListLeadsQuery,
  BulkCreateDto,
  BulkUpdateDto,
} from '../validators/lead.validator';

export class LeadController {
  // ─── GET /leads ────────────────────────────────────────────────────────────

  async getLeads(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as ListLeadsQuery;
    const result = await leadService.getLeads(query);

    sendSuccess(res, result.leads, 200, {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    });
  }

  // ─── GET /leads/:id ────────────────────────────────────────────────────────

  async getLeadById(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const lead = await leadService.getLeadById(id);
    sendSuccess(res, lead);
  }

  // ─── POST /leads ───────────────────────────────────────────────────────────

  async createLead(req: Request, res: Response): Promise<void> {
    const dto = req.body as CreateLeadDto;
    const lead = await leadService.createLead(dto);
    sendSuccess(res, lead, 201);
  }

  // ─── PUT /leads/:id ────────────────────────────────────────────────────────

  async updateLead(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const dto = req.body as UpdateLeadDto;
    const lead = await leadService.updateLead(id, dto);
    sendSuccess(res, lead);
  }

  // ─── DELETE /leads/:id ─────────────────────────────────────────────────────

  async deleteLead(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    await leadService.deleteLead(id);
    sendSuccess(res, { message: 'Lead deleted successfully' });
  }

  // ─── PATCH /leads/:id/status ───────────────────────────────────────────────

  async transitionStatus(req: Request, res: Response): Promise<void> {
    const { id } = req.params;
    const dto = req.body as StatusTransitionDto;
    const lead = await leadService.transitionStatus(id, dto);
    sendSuccess(res, lead);
  }

  // ─── POST /leads/bulk ─────────────────────────────────────────────────────

  async bulkCreate(req: Request, res: Response): Promise<void> {
    const dto = req.body as BulkCreateDto;
    const result = await leadService.bulkCreate(dto);
    // Always 200 — partial success is still a valid response
    res.status(200).json(result);
  }

  // ─── PUT /leads/bulk ──────────────────────────────────────────────────────

  async bulkUpdate(req: Request, res: Response): Promise<void> {
    const dto = req.body as BulkUpdateDto;
    const result = await leadService.bulkUpdate(dto);
    res.status(200).json(result);
  }
}

// Export a singleton instance
export const leadController = new LeadController();

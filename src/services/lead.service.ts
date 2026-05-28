/**
 * Lead service — business logic layer.
 *
 * Responsibilities:
 *   - Enforce business rules (state machine, email uniqueness)
 *   - Orchestrate repository calls
 *   - Manage cache (read-through + invalidation)
 *   - Handle bulk operations with partial success
 *
 * Controllers are intentionally thin — they delegate everything here.
 * This makes business logic unit-testable without spinning up HTTP servers.
 */

import { Lead } from '@prisma/client';
import { leadRepository, PaginatedLeads } from '../repositories/lead.repository';
import { cacheService } from '../cache/cache.service';
import { isValidTransition, getAllowedTransitions } from '../utils/stateMachine';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import {
  CreateLeadDto,
  UpdateLeadDto,
  StatusTransitionDto,
  ListLeadsQuery,
  BulkCreateDto,
  BulkUpdateDto,
} from '../validators/lead.validator';

// ─── Bulk result types ────────────────────────────────────────────────────────

export interface BulkResultItem {
  index: number;
  success: boolean;
  data?: Lead;
  error?: string;
}

export interface BulkOperationResult {
  total: number;
  successful: number;
  failed: number;
  results: BulkResultItem[];
}

// ─── Service ──────────────────────────────────────────────────────────────────

export class LeadService {
  // ─── Read ──────────────────────────────────────────────────────────────────

  /** Get a paginated, filtered list of leads (no caching — list results change frequently). */
  async getLeads(query: ListLeadsQuery): Promise<PaginatedLeads> {
    return leadRepository.findAll(query);
  }

  /**
   * Get a single lead by ID.
   * Cache-first: Redis → DB fallback. Caches the DB result on miss.
   */
  async getLeadById(id: string): Promise<Lead> {
    // 1. Try cache
    const cacheKey = cacheService.leadKey(id);
    const cached = await cacheService.get<Lead>(cacheKey);

    if (cached) {
      logger.debug({ id }, 'Cache hit for lead');
      return cached;
    }

    // 2. Fetch from DB
    const lead = await leadRepository.findById(id);
    if (!lead) {
      throw new AppError(404, `Lead with ID "${id}" not found`);
    }

    // 3. Populate cache (fire-and-forget — don't block the response)
    void cacheService.set(cacheKey, lead);

    return lead;
  }

  // ─── Write ─────────────────────────────────────────────────────────────────

  /** Create a new lead, enforcing email uniqueness. */
  async createLead(dto: CreateLeadDto): Promise<Lead> {
    // Guard: check if email already exists
    const existing = await leadRepository.findByEmail(dto.email);
    if (existing) {
      throw new AppError(
        409,
        `A lead with email "${dto.email}" already exists`,
      );
    }

    return leadRepository.create(dto);
  }

  /**
   * Update mutable lead fields.
   * If email changes, re-check uniqueness.
   * Invalidates the cache entry on success.
   */
  async updateLead(id: string, dto: UpdateLeadDto): Promise<Lead> {
    // Guard: lead must exist
    const existing = await leadRepository.findById(id);
    if (!existing) {
      throw new AppError(404, `Lead with ID "${id}" not found`);
    }

    // Guard: new email must not already be taken by another lead
    if (dto.email && dto.email !== existing.email) {
      const emailOwner = await leadRepository.findByEmail(dto.email);
      if (emailOwner) {
        throw new AppError(
          409,
          `A lead with email "${dto.email}" already exists`,
        );
      }
    }

    const updated = await leadRepository.update(id, dto);

    // Invalidate stale cache
    await cacheService.del(cacheService.leadKey(id));

    return updated;
  }

  /** Delete a lead and invalidate its cache entry. */
  async deleteLead(id: string): Promise<void> {
    const existing = await leadRepository.findById(id);
    if (!existing) {
      throw new AppError(404, `Lead with ID "${id}" not found`);
    }

    await leadRepository.delete(id);
    await cacheService.del(cacheService.leadKey(id));
  }

  /**
   * Transition a lead's status following state machine rules.
   *
   * Status updates are ONLY allowed through this method — the generic
   * updateLead() validator strips the status field entirely.
   *
   * Returns the updated lead with nextAllowedTransitions for convenience.
   */
  async transitionStatus(
    id: string,
    dto: StatusTransitionDto,
  ): Promise<Lead & { nextAllowedTransitions: string[] }> {
    const lead = await leadRepository.findById(id);
    if (!lead) {
      throw new AppError(404, `Lead with ID "${id}" not found`);
    }

    const { status: newStatus } = dto;

    if (lead.status === newStatus) {
      throw new AppError(
        400,
        `Lead is already in status "${newStatus}"`,
      );
    }

    if (!isValidTransition(lead.status, newStatus)) {
      throw new AppError(
        400,
        `Invalid status transition from ${lead.status} to ${newStatus}`,
      );
    }

    const updated = await leadRepository.updateStatus(id, newStatus);

    // Invalidate cache after status change
    await cacheService.del(cacheService.leadKey(id));

    return {
      ...updated,
      nextAllowedTransitions: getAllowedTransitions(updated.status),
    };
  }

  // ─── Bulk Operations ───────────────────────────────────────────────────────

  /**
   * Bulk create leads with partial success support.
   *
   * Each record is processed independently. A failure on one record does NOT
   * roll back others. Validation errors and business rule violations are caught
   * per-record and reported in the results array.
   */
  async bulkCreate(dto: BulkCreateDto): Promise<BulkOperationResult> {
    const results: BulkResultItem[] = [];
    let successful = 0;
    let failed = 0;

    for (let i = 0; i < dto.leads.length; i++) {
      const item = dto.leads[i];
      try {
        // Check email uniqueness per record
        const existing = await leadRepository.findByEmail(item.email);
        if (existing) {
          throw new AppError(
            409,
            `A lead with email "${item.email}" already exists`,
          );
        }

        const lead = await leadRepository.createOne(item);
        results.push({ index: i, success: true, data: lead });
        successful++;
      } catch (err) {
        const message =
          err instanceof AppError ? err.message : 'Unexpected error';
        results.push({ index: i, success: false, error: message });
        failed++;
        logger.warn({ index: i, email: item.email, err }, 'Bulk create: record failed');
      }
    }

    return { total: dto.leads.length, successful, failed, results };
  }

  /**
   * Bulk update leads with partial success support.
   *
   * Each record is identified by its ID. Missing records are reported as
   * individual failures without affecting the rest of the batch.
   */
  async bulkUpdate(dto: BulkUpdateDto): Promise<BulkOperationResult> {
    const results: BulkResultItem[] = [];
    let successful = 0;
    let failed = 0;

    for (let i = 0; i < dto.leads.length; i++) {
      const { id, ...updateData } = dto.leads[i];
      try {
        // Lead must exist
        const existing = await leadRepository.findById(id);
        if (!existing) {
          throw new AppError(404, `Lead with ID "${id}" not found`);
        }

        // Email uniqueness guard
        if (updateData.email && updateData.email !== existing.email) {
          const emailOwner = await leadRepository.findByEmail(updateData.email);
          if (emailOwner) {
            throw new AppError(
              409,
              `A lead with email "${updateData.email}" already exists`,
            );
          }
        }

        const lead = await leadRepository.updateOne(id, updateData);

        // Invalidate individual cache entries
        await cacheService.del(cacheService.leadKey(id));

        results.push({ index: i, success: true, data: lead });
        successful++;
      } catch (err) {
        const message =
          err instanceof AppError ? err.message : 'Unexpected error';
        results.push({ index: i, success: false, error: message });
        failed++;
        logger.warn({ index: i, id, err }, 'Bulk update: record failed');
      }
    }

    return { total: dto.leads.length, successful, failed, results };
  }
}

// Export a singleton instance
export const leadService = new LeadService();

/**
 * Lead repository — data access layer.
 *
 * All Prisma queries live here. The service layer never imports Prisma directly,
 * which means:
 *   1. Database logic is isolated and easy to swap (e.g., switch ORM).
 *   2. Unit tests can mock this layer without touching the database.
 *   3. Query optimizations (select, include, pagination) are centralized.
 */

import { Prisma, Lead, LeadStatus } from '@prisma/client';
import { prisma } from '../config/database';
import {
  CreateLeadDto,
  UpdateLeadDto,
  ListLeadsQuery,
} from '../validators/lead.validator';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PaginatedLeads {
  leads: Lead[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ─── Repository ───────────────────────────────────────────────────────────────

export class LeadRepository {
  /**
   * Find all leads with optional filters and pagination.
   * Filters: status (exact), email (exact), name (case-insensitive contains).
   */
  async findAll(query: ListLeadsQuery): Promise<PaginatedLeads> {
    const { status, email, name, page, limit } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.LeadWhereInput = {
      ...(status && { status }),
      ...(email && { email }),
      ...(name && { name: { contains: name, mode: 'insensitive' } }),
    };

    const [leads, total] = await prisma.$transaction([
      prisma.lead.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.lead.count({ where }),
    ]);

    return {
      leads,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /** Find a single lead by its UUID. Returns null if not found. */
  async findById(id: string): Promise<Lead | null> {
    return prisma.lead.findUnique({ where: { id } });
  }

  /** Find a lead by email — used to enforce the unique email constraint. */
  async findByEmail(email: string): Promise<Lead | null> {
    return prisma.lead.findUnique({ where: { email } });
  }

  /** Create a new lead record. */
  async create(data: CreateLeadDto): Promise<Lead> {
    return prisma.lead.create({ data });
  }

  /**
   * Update mutable lead fields (name, email, phone, source).
   * Status updates are intentionally excluded — use updateStatus() instead.
   */
  async update(id: string, data: UpdateLeadDto): Promise<Lead> {
    return prisma.lead.update({ where: { id }, data });
  }

  /**
   * Update only the status field.
   * Separated from update() to make status transitions explicit and auditable.
   */
  async updateStatus(id: string, status: LeadStatus): Promise<Lead> {
    return prisma.lead.update({ where: { id }, data: { status } });
  }

  /** Delete a lead by ID. */
  async delete(id: string): Promise<Lead> {
    return prisma.lead.delete({ where: { id } });
  }

  // ─── Bulk Operations ───────────────────────────────────────────────────────

  /**
   * Create a single lead — used inside bulk loops.
   * Kept separate from create() to allow individual error wrapping per record.
   */
  async createOne(data: CreateLeadDto): Promise<Lead> {
    return prisma.lead.create({ data });
  }

  /**
   * Update a single lead — used inside bulk loops.
   * Kept separate to allow individual error wrapping per record.
   */
  async updateOne(id: string, data: UpdateLeadDto): Promise<Lead> {
    return prisma.lead.update({ where: { id }, data });
  }
}

// Export a singleton instance
export const leadRepository = new LeadRepository();

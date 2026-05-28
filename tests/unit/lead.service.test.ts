/**
 * Unit tests — LeadService
 *
 * The repository and cache modules are mocked at the module level so these
 * tests run fast, in-memory, with zero database or Redis dependencies.
 *
 * Focus: business logic — state machine enforcement, email uniqueness,
 * 404 handling, bulk partial success, cache invalidation calls.
 */

import { LeadStatus } from '@prisma/client';
import { AppError } from '../../src/utils/AppError';

// ─── Mock modules BEFORE importing the service ───────────────────────────────

jest.mock('../../src/repositories/lead.repository', () => ({
  leadRepository: {
    findAll: jest.fn(),
    findById: jest.fn(),
    findByEmail: jest.fn(),
    create: jest.fn(),
    createOne: jest.fn(),
    update: jest.fn(),
    updateOne: jest.fn(),
    updateStatus: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('../../src/cache/cache.service', () => ({
  cacheService: {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
    leadKey: jest.fn((id: string) => `lead:${id}`),
  },
}));

// Mock logger to avoid noise in test output
jest.mock('../../src/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() },
}));

// Import service AFTER mocks are set up
import { leadService } from '../../src/services/lead.service';
import { leadRepository } from '../../src/repositories/lead.repository';
import { cacheService } from '../../src/cache/cache.service';

// ─── Typed mock helpers ───────────────────────────────────────────────────────

const mockRepo = leadRepository as jest.Mocked<typeof leadRepository>;
const mockCache = cacheService as jest.Mocked<typeof cacheService>;

function makeLead(overrides: Record<string, unknown> = {}) {
  return {
    id: 'test-uuid-1234',
    name: 'Alice Johnson',
    email: 'alice@example.com',
    phone: null as string | null,
    status: LeadStatus.NEW,
    source: 'Website' as string | null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  // Default cache: always miss
  mockCache.get.mockResolvedValue(null);
  mockCache.set.mockResolvedValue(undefined);
  mockCache.del.mockResolvedValue(undefined);
  mockCache.leadKey.mockImplementation((id: string) => `lead:${id}`);
});

// ─── createLead ───────────────────────────────────────────────────────────────

describe('LeadService.createLead()', () => {
  it('creates a lead successfully when email is unique', async () => {
    const lead = makeLead();
    mockRepo.findByEmail.mockResolvedValue(null);
    mockRepo.create.mockResolvedValue(lead);

    const result = await leadService.createLead({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      status: LeadStatus.NEW,
    });

    expect(result).toEqual(lead);
    expect(mockRepo.findByEmail).toHaveBeenCalledWith('alice@example.com');
    expect(mockRepo.create).toHaveBeenCalledTimes(1);
  });

  it('throws 409 when email already exists', async () => {
    mockRepo.findByEmail.mockResolvedValue(makeLead());

    await expect(
      leadService.createLead({
        name: 'Bob',
        email: 'alice@example.com',
        status: LeadStatus.NEW,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(mockRepo.create).not.toHaveBeenCalled();
  });
});

// ─── getLeadById ─────────────────────────────────────────────────────────────

describe('LeadService.getLeadById()', () => {
  it('returns lead from DB when cache misses', async () => {
    const lead = makeLead();
    mockCache.get.mockResolvedValue(null);
    mockRepo.findById.mockResolvedValue(lead);

    const result = await leadService.getLeadById(lead.id);

    expect(result).toEqual(lead);
    expect(mockRepo.findById).toHaveBeenCalledWith(lead.id);
    expect(mockCache.set).toHaveBeenCalledWith(`lead:${lead.id}`, lead);
  });

  it('throws 404 when lead does not exist', async () => {
    mockCache.get.mockResolvedValue(null);
    mockRepo.findById.mockResolvedValue(null);

    await expect(leadService.getLeadById('nonexistent-id')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

// ─── updateLead ───────────────────────────────────────────────────────────────

describe('LeadService.updateLead()', () => {
  it('throws 404 when updating a non-existent lead', async () => {
    mockRepo.findById.mockResolvedValue(null);

    await expect(
      leadService.updateLead('ghost-id', { name: 'New Name' }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 409 when new email is taken by another lead', async () => {
    const existing = makeLead();
    const emailOwner = makeLead({ id: 'other-id', email: 'taken@example.com' });
    mockRepo.findById.mockResolvedValue(existing);
    mockRepo.findByEmail.mockResolvedValue(emailOwner);

    await expect(
      leadService.updateLead(existing.id, { email: 'taken@example.com' }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('invalidates cache on successful update', async () => {
    const lead = makeLead();
    const updated = { ...lead, name: 'Updated Name' };
    mockRepo.findById.mockResolvedValue(lead);
    mockRepo.findByEmail.mockResolvedValue(null);
    mockRepo.update.mockResolvedValue(updated);

    await leadService.updateLead(lead.id, { name: 'Updated Name' });

    expect(mockCache.del).toHaveBeenCalledWith(`lead:${lead.id}`);
  });
});

// ─── transitionStatus ─────────────────────────────────────────────────────────

describe('LeadService.transitionStatus()', () => {
  it('transitions NEW → CONTACTED successfully', async () => {
    const lead = makeLead({ status: LeadStatus.NEW });
    const updated = { ...lead, status: LeadStatus.CONTACTED };
    mockRepo.findById.mockResolvedValue(lead);
    mockRepo.updateStatus.mockResolvedValue(updated);

    const result = await leadService.transitionStatus(lead.id, {
      status: LeadStatus.CONTACTED,
    });

    expect(result.status).toBe(LeadStatus.CONTACTED);
    expect(result.nextAllowedTransitions).toContain(LeadStatus.QUALIFIED);
    expect(mockCache.del).toHaveBeenCalledWith(`lead:${lead.id}`);
  });

  it('throws 400 for invalid transition NEW → CONVERTED', async () => {
    const lead = makeLead({ status: LeadStatus.NEW });
    mockRepo.findById.mockResolvedValue(lead);

    await expect(
      leadService.transitionStatus(lead.id, { status: LeadStatus.CONVERTED }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: expect.stringContaining('Invalid status transition from NEW to CONVERTED'),
    });

    expect(mockRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('throws 400 when transitioning from terminal CONVERTED state', async () => {
    const lead = makeLead({ status: LeadStatus.CONVERTED });
    mockRepo.findById.mockResolvedValue(lead);

    await expect(
      leadService.transitionStatus(lead.id, { status: LeadStatus.LOST }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('throws 400 when transitioning to the same status', async () => {
    const lead = makeLead({ status: LeadStatus.NEW });
    mockRepo.findById.mockResolvedValue(lead);

    await expect(
      leadService.transitionStatus(lead.id, { status: LeadStatus.NEW }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('throws 404 when lead not found', async () => {
    mockRepo.findById.mockResolvedValue(null);

    await expect(
      leadService.transitionStatus('ghost-id', { status: LeadStatus.CONTACTED }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('CONTACTED → LOST is valid', async () => {
    const lead = makeLead({ status: LeadStatus.CONTACTED });
    const updated = { ...lead, status: LeadStatus.LOST };
    mockRepo.findById.mockResolvedValue(lead);
    mockRepo.updateStatus.mockResolvedValue(updated);

    const result = await leadService.transitionStatus(lead.id, {
      status: LeadStatus.LOST,
    });

    expect(result.status).toBe(LeadStatus.LOST);
    expect(result.nextAllowedTransitions).toEqual([]);
  });
});

// ─── deleteLead ───────────────────────────────────────────────────────────────

describe('LeadService.deleteLead()', () => {
  it('deletes lead and invalidates cache', async () => {
    const lead = makeLead();
    mockRepo.findById.mockResolvedValue(lead);
    mockRepo.delete.mockResolvedValue(lead);

    await leadService.deleteLead(lead.id);

    expect(mockRepo.delete).toHaveBeenCalledWith(lead.id);
    expect(mockCache.del).toHaveBeenCalledWith(`lead:${lead.id}`);
  });

  it('throws 404 when lead not found', async () => {
    mockRepo.findById.mockResolvedValue(null);

    await expect(leadService.deleteLead('ghost-id')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

// ─── bulkCreate ───────────────────────────────────────────────────────────────

describe('LeadService.bulkCreate()', () => {
  it('returns partial success — one pass, one fail', async () => {
    const goodLead = makeLead({ email: 'good@example.com' });

    mockRepo.findByEmail
      .mockResolvedValueOnce(null)         // record 0: email free
      .mockResolvedValueOnce(makeLead());  // record 1: email taken

    mockRepo.createOne.mockResolvedValue(goodLead);

    const result = await leadService.bulkCreate({
      leads: [
        { name: 'Good', email: 'good@example.com', status: LeadStatus.NEW },
        { name: 'Duplicate', email: 'alice@example.com', status: LeadStatus.NEW },
      ],
    });

    expect(result.total).toBe(2);
    expect(result.successful).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.results[0].success).toBe(true);
    expect(result.results[0].data).toEqual(goodLead);
    expect(result.results[1].success).toBe(false);
    expect(result.results[1].error).toContain('already exists');
  });

  it('handles all successes', async () => {
    const lead = makeLead();
    mockRepo.findByEmail.mockResolvedValue(null);
    mockRepo.createOne.mockResolvedValue(lead);

    const result = await leadService.bulkCreate({
      leads: [
        { name: 'A', email: 'a@example.com', status: LeadStatus.NEW },
        { name: 'B', email: 'b@example.com', status: LeadStatus.NEW },
      ],
    });

    expect(result.total).toBe(2);
    expect(result.successful).toBe(2);
    expect(result.failed).toBe(0);
  });
});

// ─── bulkUpdate ───────────────────────────────────────────────────────────────

describe('LeadService.bulkUpdate()', () => {
  it('returns partial success — one pass, one nonexistent lead, one duplicate email', async () => {
    const existingLead1 = makeLead({ id: 'id-1', email: 'one@example.com' });
    const existingLead2 = makeLead({ id: 'id-2', email: 'two@example.com' });
    const existingLead3 = makeLead({ id: 'id-3', email: 'three@example.com' });

    // Mock findById for existing leads
    mockRepo.findById
      .mockResolvedValueOnce(existingLead1)  // record 0: found
      .mockResolvedValueOnce(null)           // record 1: not found
      .mockResolvedValueOnce(existingLead3); // record 2: found

    // Mock findByEmail to detect duplicate email for record 2
    mockRepo.findByEmail
      .mockResolvedValueOnce(null)           // record 0: email update to 'new-one@example.com' (free)
      .mockResolvedValueOnce(existingLead2);  // record 2: email update to 'two@example.com' (taken)

    // Mock updateOne for the successful one
    const updatedLead1 = { ...existingLead1, name: 'Updated One', email: 'new-one@example.com' };
    mockRepo.updateOne.mockResolvedValue(updatedLead1);

    const result = await leadService.bulkUpdate({
      leads: [
        { id: 'id-1', name: 'Updated One', email: 'new-one@example.com' },
        { id: 'id-2', name: 'Ghost' },
        { id: 'id-3', email: 'two@example.com' },
      ],
    });

    expect(result.total).toBe(3);
    expect(result.successful).toBe(1);
    expect(result.failed).toBe(2);

    expect(result.results[0].success).toBe(true);
    expect(result.results[0].data).toEqual(updatedLead1);
    expect(mockCache.del).toHaveBeenCalledWith('lead:id-1');

    expect(result.results[1].success).toBe(false);
    expect(result.results[1].error).toContain('not found');

    expect(result.results[2].success).toBe(false);
    expect(result.results[2].error).toContain('already exists');
  });
});

// ─── AppError ─────────────────────────────────────────────────────────────────

describe('AppError', () => {
  it('is an instance of Error', () => {
    const err = new AppError(404, 'Not found');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AppError);
  });

  it('exposes statusCode and message', () => {
    const err = new AppError(400, 'Bad request');
    expect(err.statusCode).toBe(400);
    expect(err.message).toBe('Bad request');
    expect(err.isOperational).toBe(true);
  });
});

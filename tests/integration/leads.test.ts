/**
 * Integration tests — Lead API endpoints
 *
 * Uses Supertest to fire real HTTP requests against the Express app.
 * Requires a live PostgreSQL database (configured via TEST_DATABASE_URL or
 * the standard DATABASE_URL in .env).
 *
 * Test isolation: each describe block cleans the relevant data before running.
 *
 * Run:  npm test
 */

import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/config/database';
import { LeadStatus } from '@prisma/client';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function cleanLeads() {
  await prisma.lead.deleteMany();
}

function makeLeadPayload(overrides = {}) {
  return {
    name: 'Test Lead',
    email: `test.${Date.now()}@example.com`,
    phone: '+1-555-0001',
    source: 'Test Suite',
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Lead API — Integration Tests', () => {
  beforeAll(async () => {
    await cleanLeads();
  });

  afterAll(async () => {
    await cleanLeads();
    await prisma.$disconnect();
  });

  // ─── POST /leads ────────────────────────────────────────────────────────

  describe('POST /api/v1/leads', () => {
    it('creates a lead and returns 201', async () => {
      const payload = makeLeadPayload();

      const res = await request(app)
        .post('/api/v1/leads')
        .send(payload)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data.email).toBe(payload.email);
      expect(res.body.data.status).toBe(LeadStatus.NEW);
      expect(res.body.data.id).toBeDefined();
    });

    it('returns 422 when name is missing', async () => {
      const res = await request(app)
        .post('/api/v1/leads')
        .send({ email: 'valid@example.com' })
        .expect(422);

      expect(res.body.success).toBe(false);
      expect(res.body.errors).toBeInstanceOf(Array);
    });

    it('returns 422 for invalid email', async () => {
      const res = await request(app)
        .post('/api/v1/leads')
        .send({ name: 'Test', email: 'not-an-email' })
        .expect(422);

      expect(res.body.success).toBe(false);
    });

    it('returns 409 when email is already taken', async () => {
      const payload = makeLeadPayload({ email: 'duplicate@example.com' });
      await request(app).post('/api/v1/leads').send(payload).expect(201);

      const res = await request(app)
        .post('/api/v1/leads')
        .send(payload)
        .expect(409);

      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('already exists');
    });
  });

  // ─── GET /leads ─────────────────────────────────────────────────────────

  describe('GET /api/v1/leads', () => {
    beforeAll(async () => {
      await cleanLeads();
      await prisma.lead.createMany({
        data: [
          { name: 'Alice', email: 'alice@test.com', status: LeadStatus.NEW },
          { name: 'Bob', email: 'bob@test.com', status: LeadStatus.CONTACTED },
          { name: 'Carol', email: 'carol@test.com', status: LeadStatus.QUALIFIED },
        ],
      });
    });

    it('returns all leads with pagination meta', async () => {
      const res = await request(app).get('/api/v1/leads').expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.data.length).toBeGreaterThanOrEqual(3);
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('page');
    });

    it('filters by status', async () => {
      const res = await request(app)
        .get('/api/v1/leads?status=NEW')
        .expect(200);

      expect(res.body.data.every((l: { status: string }) => l.status === 'NEW')).toBe(true);
    });

    it('filters by name (partial, case-insensitive)', async () => {
      const res = await request(app)
        .get('/api/v1/leads?name=alice')
        .expect(200);

      expect(res.body.data.some((l: { name: string }) => l.name.toLowerCase().includes('alice'))).toBe(true);
    });

    it('returns 422 for invalid status filter', async () => {
      await request(app).get('/api/v1/leads?status=INVALID').expect(422);
    });
  });

  // ─── GET /leads/:id ─────────────────────────────────────────────────────

  describe('GET /api/v1/leads/:id', () => {
    let leadId: string;

    beforeAll(async () => {
      const lead = await prisma.lead.create({
        data: { name: 'Single Lead', email: 'single@test.com' },
      });
      leadId = lead.id;
    });

    it('returns the lead by ID', async () => {
      const res = await request(app)
        .get(`/api/v1/leads/${leadId}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe(leadId);
    });

    it('returns 404 for non-existent ID', async () => {
      const res = await request(app)
        .get('/api/v1/leads/00000000-0000-0000-0000-000000000000')
        .expect(404);

      expect(res.body.success).toBe(false);
    });
  });

  // ─── PUT /leads/:id ─────────────────────────────────────────────────────

  describe('PUT /api/v1/leads/:id', () => {
    let leadId: string;

    beforeAll(async () => {
      const lead = await prisma.lead.create({
        data: { name: 'Update Me', email: `update.${Date.now()}@test.com` },
      });
      leadId = lead.id;
    });

    it('updates mutable fields', async () => {
      const res = await request(app)
        .put(`/api/v1/leads/${leadId}`)
        .send({ name: 'Updated Name', source: 'LinkedIn' })
        .expect(200);

      expect(res.body.data.name).toBe('Updated Name');
      expect(res.body.data.source).toBe('LinkedIn');
    });

    it('returns 422 for empty request body', async () => {
      await request(app)
        .put(`/api/v1/leads/${leadId}`)
        .send({})
        .expect(422);
    });
  });

  // ─── DELETE /leads/:id ───────────────────────────────────────────────────

  describe('DELETE /api/v1/leads/:id', () => {
    it('deletes the lead and returns 200', async () => {
      const lead = await prisma.lead.create({
        data: { name: 'Delete Me', email: `delete.${Date.now()}@test.com` },
      });

      await request(app).delete(`/api/v1/leads/${lead.id}`).expect(200);

      // Verify it's gone
      await request(app)
        .get(`/api/v1/leads/${lead.id}`)
        .expect(404);
    });

    it('returns 404 for non-existent ID', async () => {
      await request(app)
        .delete('/api/v1/leads/00000000-0000-0000-0000-000000000000')
        .expect(404);
    });
  });

  // ─── PATCH /leads/:id/status ─────────────────────────────────────────────

  describe('PATCH /api/v1/leads/:id/status', () => {
    let leadId: string;

    beforeEach(async () => {
      const lead = await prisma.lead.create({
        data: { name: 'State Lead', email: `state.${Date.now()}@test.com`, status: LeadStatus.NEW },
      });
      leadId = lead.id;
    });

    it('transitions NEW → CONTACTED successfully', async () => {
      const res = await request(app)
        .patch(`/api/v1/leads/${leadId}/status`)
        .send({ status: 'CONTACTED' })
        .expect(200);

      expect(res.body.data.status).toBe('CONTACTED');
      expect(res.body.data.nextAllowedTransitions).toContain('QUALIFIED');
    });

    it('returns 400 for invalid transition NEW → CONVERTED', async () => {
      const res = await request(app)
        .patch(`/api/v1/leads/${leadId}/status`)
        .send({ status: 'CONVERTED' })
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Invalid status transition from NEW to CONVERTED');
    });

    it('returns 422 for invalid status value', async () => {
      await request(app)
        .patch(`/api/v1/leads/${leadId}/status`)
        .send({ status: 'FLYING' })
        .expect(422);
    });
  });

  // ─── POST /leads/bulk ────────────────────────────────────────────────────

  describe('POST /api/v1/leads/bulk', () => {
    it('creates multiple leads with partial success reporting', async () => {
      // Pre-create one to cause a conflict
      const existing = await prisma.lead.create({
        data: { name: 'Existing', email: 'bulk.existing@test.com' },
      });

      const res = await request(app)
        .post('/api/v1/leads/bulk')
        .send({
          leads: [
            { name: 'Bulk New 1', email: `bulk.new1.${Date.now()}@test.com` },
            { name: 'Duplicate', email: existing.email }, // will fail
          ],
        })
        .expect(200);

      expect(res.body.total).toBe(2);
      expect(res.body.successful).toBe(1);
      expect(res.body.failed).toBe(1);
      expect(res.body.results[0].success).toBe(true);
      expect(res.body.results[1].success).toBe(false);
      expect(res.body.results[1].error).toContain('already exists');
    });
  });

  // ─── PUT /leads/bulk ─────────────────────────────────────────────────────

  describe('PUT /api/v1/leads/bulk', () => {
    it('updates multiple leads with partial success reporting', async () => {
      // Pre-create two leads
      const lead1 = await prisma.lead.create({
        data: { name: 'Lead One', email: `one.${Date.now()}@test.com` },
      });
      const lead2 = await prisma.lead.create({
        data: { name: 'Lead Two', email: `two.${Date.now()}@test.com` },
      });

      const res = await request(app)
        .put('/api/v1/leads/bulk')
        .send({
          leads: [
            { id: lead1.id, name: 'Lead One Updated' },
            { id: lead2.id, email: lead1.email }, // taken, will fail
            { id: '00000000-0000-0000-0000-000000000000', name: 'Ghost' }, // nonexistent, will fail
          ],
        })
        .expect(200);

      expect(res.body.total).toBe(3);
      expect(res.body.successful).toBe(1);
      expect(res.body.failed).toBe(2);
      expect(res.body.results[0].success).toBe(true);
      expect(res.body.results[0].data.name).toBe('Lead One Updated');
      expect(res.body.results[1].success).toBe(false);
      expect(res.body.results[1].error).toContain('already exists');
      expect(res.body.results[2].success).toBe(false);
      expect(res.body.results[2].error).toContain('not found');
    });
  });
});

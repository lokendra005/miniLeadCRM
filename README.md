# 🎯 Lead Management CRM API

A production-grade RESTful Lead Management CRM backend with state machine enforcement, Redis caching, bulk operations, and OpenAPI documentation.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Tech Stack](#tech-stack)
- [Why These Technologies](#why-these-technologies)
- [Architecture](#architecture)
- [Setup Instructions](#setup-instructions)
- [Environment Variables](#environment-variables)
- [Running Locally](#running-locally)
- [Docker Setup](#docker-setup)
- [API Documentation](#api-documentation)
- [State Machine](#state-machine)
- [Caching Strategy](#caching-strategy)
- [Design Decisions](#design-decisions)
- [Scaling Considerations](#scaling-considerations)
- [Tradeoffs](#tradeoffs)
- [Future Improvements](#future-improvements)

---

## Project Overview

A RESTful API for managing sales leads through a structured lifecycle. Leads move through the following states — and only in valid sequences:

```
NEW → CONTACTED → QUALIFIED → CONVERTED
           ↓           ↓           ↓
          LOST        LOST        (terminal)
```

Key features:
- **Full CRUD** for leads with validation and pagination
- **State machine** enforcement — invalid transitions return 400 with clear error messages
- **Redis caching** on individual lead lookups with graceful fallback
- **Bulk create/update** with partial success support (one failure doesn't fail the batch)
- **OpenAPI/Swagger docs** at `/api/docs`
- **Structured logging** via Pino
- **Docker + Docker Compose** for one-command local setup

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 LTS |
| Framework | Express.js |
| Language | TypeScript 5 |
| ORM | Prisma 5 |
| Database | PostgreSQL 16 |
| Cache | Redis 7 + ioredis |
| Validation | Zod |
| Logging | Pino + pino-http |
| API Docs | Swagger (swagger-jsdoc + swagger-ui-express) |
| Testing | Jest + Supertest |
| Containerization | Docker + Docker Compose |

---

## Why These Technologies

### Node.js + Express
- Async-first I/O model suits CRM workloads (database + cache round-trips)
- Express chosen over NestJS for **interview clarity** — the middleware chain is explicit and readable; no decorators or dependency injection magic obscuring the architecture
- TypeScript adds compile-time safety without framework overhead

### PostgreSQL
- ACID-compliant transactions for safe status transitions
- Native `ENUM` type for lead statuses
- Strong support for `uuid` primary keys
- Mature ecosystem with excellent Prisma integration

### Prisma
- Type-safe query builder — TypeScript types are generated from the schema, so ORM types and validation types never drift apart
- First-class migration tooling
- Readable query syntax — easy for reviewers to understand without ORM expertise

### Zod
- TypeScript-first validation — inferred types from schemas eliminate duplication
- Composable (update schema reuses create schema fields)
- Clear, field-level error messages out of the box

### Redis + ioredis
- Low-latency read-through cache for frequently accessed lead records
- Configured as optional — the app degrades gracefully if Redis is unavailable

---

## Architecture

```
src/
├── config/           # env validation, Prisma singleton, Redis client
├── controllers/      # HTTP layer — parse req, call service, send res
├── services/         # Business logic — state machine, CRUD, bulk ops, cache
├── repositories/     # Data access layer — all Prisma queries live here
├── routes/           # Express router definitions
├── middleware/       # errorHandler, validate, requestLogger
├── validators/       # Zod schemas + inferred TypeScript types
├── cache/            # Redis-backed cache service with fallback
├── utils/            # AppError, response helpers, logger, asyncHandler
└── app.ts            # Express setup (import in tests — no HTTP listen)
server.ts             # Entry point — binds to port, graceful shutdown
```

### Request Flow

```
HTTP Request
    │
    ▼
requestLogger (pino-http)
    │
    ▼
validate middleware (Zod schema)
    │  ← Returns 422 on failure
    ▼
asyncHandler (catch async errors → next(err))
    │
    ▼
Controller (parse req, call service, send res)
    │
    ▼
Service (business logic, cache, state machine)
    │
    ▼
Repository (Prisma queries)
    │
    ▼
PostgreSQL / Redis
    │
    ▼
errorHandler (AppError | ZodError | PrismaError → JSON)
```

---

## Setup Instructions

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+ (optional — app works without it)
- npm 10+

### 1. Clone and install

```bash
git clone <repo-url>
cd MINILEADCRM
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your database credentials
```

### 3. Run migrations and seed

```bash
npm run prisma:migrate   # Run database migrations
npm run prisma:seed      # Optional: seed 10 sample leads
```

### 4. Start development server

```bash
npm run dev
```

Server starts at `http://localhost:3000`  
Swagger docs at `http://localhost:3000/api/docs`

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | No | `development` | Runtime environment |
| `PORT` | No | `3000` | HTTP port |
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection string |
| `REDIS_URL` | No | — | Redis URL (app works without it) |
| `CACHE_TTL` | No | `300` | Cache TTL in seconds |
| `LOG_LEVEL` | No | `info` | Pino log level |

---

## Running Locally

```bash
# Development (auto-reload on file change)
npm run dev

# Production build
npm run build
npm start

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# TypeScript type check (no compile)
npm run typecheck

# Open Prisma Studio (DB browser)
npm run prisma:studio
```

---

## Docker Setup

### One command — full stack (app + PostgreSQL + Redis):

```bash
docker compose up
```

This starts:
- `lead_crm_db` — PostgreSQL on port 5435 (mapped from 5432 to avoid host conflicts)
- `lead_crm_redis` — Redis on port 6379
- `lead_crm_api` — API on port 3000

### Useful Docker commands

```bash
# Build and start in background
docker compose up -d --build

# View logs
docker compose logs -f api

# Run migrations inside container
docker compose exec api npx prisma migrate deploy

# Seed data
docker compose exec api node -e "require('./dist/prisma/seed.js')"

# Stop everything
docker compose down

# Stop and remove volumes (wipe DB)
docker compose down -v
```

---

## API Documentation

Interactive Swagger UI: **`http://localhost:3000/api/docs`**  
OpenAPI JSON spec: **`http://localhost:3000/api/docs.json`** (importable into Postman)

### Endpoint Reference

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/health` | Health check |
| `POST` | `/api/v1/leads` | Create a lead |
| `GET` | `/api/v1/leads` | List leads (filter + paginate) |
| `GET` | `/api/v1/leads/:id` | Get a single lead |
| `PUT` | `/api/v1/leads/:id` | Update lead fields |
| `DELETE` | `/api/v1/leads/:id` | Delete a lead |
| `PATCH` | `/api/v1/leads/:id/status` | Transition lead status |
| `POST` | `/api/v1/leads/bulk` | Bulk create leads |
| `PUT` | `/api/v1/leads/bulk` | Bulk update leads |

### Query Parameters for `GET /leads`

| Param | Type | Description |
|---|---|---|
| `status` | `LeadStatus` | Filter by exact status |
| `email` | `string` | Filter by exact email |
| `name` | `string` | Partial case-insensitive name search |
| `page` | `number` | Page number (default: 1) |
| `limit` | `number` | Results per page (default: 20, max: 100) |

### Example Requests

**Create a lead:**
```bash
curl -X POST http://localhost:3000/api/v1/leads \
  -H "Content-Type: application/json" \
  -d '{"name": "Alice Johnson", "email": "alice@example.com", "source": "Website"}'
```

**Transition status (valid):**
```bash
curl -X PATCH http://localhost:3000/api/v1/leads/<id>/status \
  -H "Content-Type: application/json" \
  -d '{"status": "CONTACTED"}'
```

**Transition status (invalid — returns 400):**
```bash
curl -X PATCH http://localhost:3000/api/v1/leads/<id>/status \
  -H "Content-Type: application/json" \
  -d '{"status": "CONVERTED"}'
# → { "success": false, "message": "Invalid status transition from NEW to CONVERTED" }
```

**Bulk create (partial success):**
```bash
curl -X POST http://localhost:3000/api/v1/leads/bulk \
  -H "Content-Type: application/json" \
  -d '{
    "leads": [
      {"name": "Lead 1", "email": "lead1@example.com"},
      {"name": "Lead 2", "email": "INVALID_EMAIL"}
    ]
  }'
# → { "total": 2, "successful": 1, "failed": 1, "results": [...] }
```

---

## State Machine

The lead lifecycle is enforced by a declarative transition map:

```typescript
const ALLOWED_TRANSITIONS = {
  NEW:       ['CONTACTED', 'LOST'],
  CONTACTED: ['QUALIFIED',  'LOST'],
  QUALIFIED: ['CONVERTED',  'LOST'],
  CONVERTED: [],   // terminal
  LOST:      [],   // terminal
}
```

**Design rationale:**
- `LOST` is reachable from any non-terminal state — sales teams can mark a lead lost at any point
- `CONVERTED` is strictly terminal — cannot be "unconverted" to preserve audit integrity
- Status updates are only allowed through `PATCH /leads/:id/status` — the generic `PUT /leads/:id` validator strips the `status` field entirely, making the separation architectural rather than just policy

**Invalid transitions return:**
```json
{
  "success": false,
  "message": "Invalid status transition from NEW to CONVERTED"
}
```

---

## Caching Strategy

### Overview

| Aspect | Detail |
|---|---|
| Cache store | Redis (optional, graceful fallback) |
| Strategy | Read-through (on GET /leads/:id) |
| Key pattern | `lead:{id}` |
| TTL | 5 minutes (configurable via `CACHE_TTL`) |
| Invalidation | On PUT, DELETE, PATCH /status |

### Read-through flow

```
GET /leads/:id
    │
    ├─ Redis HIT → return cached lead (fast path)
    │
    └─ Redis MISS → query DB → cache result → return lead
```

### Invalidation

Any mutation (update, delete, status transition) calls `cache.del('lead:{id}')` immediately after the DB write succeeds.

### Graceful degradation

If Redis is down or the `REDIS_URL` env var is not set:
- All cache operations silently return `null` (get) or no-op (set/del)
- A `WARN` log is emitted
- The application serves all requests from the database — no user-facing errors

### Tradeoffs

**Why not cache `GET /leads` (list)?**  
List results are affected by any write to any lead. Invalidating a list cache reliably requires tracking which cache keys are affected (e.g., by status, page, filter) — the complexity outweighs the benefit for this dataset size. Cache individual records; lists go direct to DB.

**Why not use a write-through strategy?**  
On create, we don't have a cache miss (the record is brand new). Write-through would populate cache unnecessarily for records that may never be read again. Read-through is more efficient.

---

## Design Decisions

### Email uniqueness
The database enforces a `UNIQUE` constraint on `email`. In a real-world CRM, this is debatable (a contact might re-enter the pipeline years later). The constraint is here to demonstrate production thinking — in practice, you might add a `deactivated_at` column and allow "soft-deleted" leads to free the email.

### Separation of `updateLead` and `transitionStatus`
The `PUT /leads/:id` validator uses Zod's `.omit({ status: true })` to strip the status field. This makes it architecturally impossible to change status via the generic update endpoint — the separation is enforced by the type system, not just documentation.

### Repository pattern
All Prisma queries live in `lead.repository.ts`. The service layer never imports Prisma directly. This makes unit testing straightforward (mock the repo) and makes it possible to swap the ORM without touching business logic.

### Bulk operations
Each record in a bulk request is processed individually in a loop. A transaction spanning the entire batch would mean one validation error rolls back all successful inserts — which is the opposite of "partial success". Individual error isolation is the correct tradeoff here.

---

## Scaling Considerations

### Database
- Indexes on `status`, `email`, and `created_at` cover the most common query patterns
- Connection pooling via Prisma's built-in pool (configurable via `connection_limit` in `DATABASE_URL`)
- For high write loads: consider PgBouncer between the app and PostgreSQL

### Horizontal scaling
- The app is stateless — multiple instances can run behind a load balancer
- Redis provides a shared cache layer across all instances (no stale data from local memory caches)
- Session state, if added, should also be stored in Redis

### Race conditions
- **Status transition**: Two concurrent requests to transition the same lead could both read `NEW` and both attempt `NEW → CONTACTED`. Mitigation: use optimistic locking with a `version` field or a `WHERE status = $current_status` condition in the UPDATE.
- **Email uniqueness**: Two concurrent creates with the same email could both pass the service-level check before either write completes. The database unique constraint acts as the ultimate safeguard — one will succeed, one will receive a Prisma P2002 error → 409.

### Future queue/event-driven evolution
- Status transitions are natural domain events: `LeadContacted`, `LeadConverted`, `LeadLost`
- These could be published to a message queue (e.g., BullMQ, RabbitMQ, Kafka) for downstream consumers (email notifications, analytics pipelines, CRM sync)
- The service layer already isolates this logic — adding a `publish()` call after a successful transition is a one-line change

---

## Tradeoffs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Framework | Express | NestJS | Clarity over convention for interview context |
| Cache scope | Individual leads only | Full list cache | List invalidation complexity outweighs benefit |
| Email uniqueness | DB constraint | Application-level only | DB is the safety net; app check improves UX |
| Bulk strategy | Per-record loop | DB transaction | Partial success requires isolation |
| Auth | Not implemented | JWT / API keys | Out of scope; placeholder documented |

---

## Future Improvements

| Area | Improvement |
|---|---|
| Auth | JWT authentication + role-based access control |
| Audit log | `lead_status_history` table to track all transitions with timestamps + actor |
| Optimistic locking | `version` field to prevent concurrent transition conflicts |
| Pagination | Cursor-based pagination for large datasets (more efficient than offset) |
| Events | Publish domain events on status transitions for downstream integrations |
| Rate limiting | express-rate-limit to prevent API abuse |
| Metrics | Prometheus metrics endpoint for Grafana dashboards |
| Soft delete | `deleted_at` column instead of hard deletes, for data recovery |
| Multi-tenancy | `tenant_id` column for SaaS use cases |
| Search | Full-text search with PostgreSQL `tsvector` or Elasticsearch |

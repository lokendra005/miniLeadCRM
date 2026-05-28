/**
 * Express application setup.
 *
 * Separated from server.ts (the HTTP listener) so the app instance can be
 * imported in integration tests without starting an actual server.
 *
 * Middleware stack (in order):
 *   1. helmet         — Security headers
 *   2. cors           — Cross-origin resource sharing
 *   3. json parser    — Parse application/json bodies
 *   4. requestLogger  — Structured HTTP request logging
 *   5. API routes     — /api/v1/...
 *   6. Swagger UI     — /api/docs
 *   7. 404 handler    — Catch unmatched routes
 *   8. errorHandler   — Centralized error → JSON response
 */

import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';

import { env } from './config/env';
import router from './routes/index';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { sendError } from './utils/response';

// ─── Swagger / OpenAPI ────────────────────────────────────────────────────────

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Lead Management CRM API',
      version: '1.0.0',
      description:
        'A production-grade RESTful Lead Management CRM API with state machine enforcement, caching, and bulk operations.',
      contact: { name: 'API Support', email: 'support@leadcrm.io' },
    },
    servers: [
      {
        url: `http://localhost:${env.PORT}/api/v1`,
        description: 'Local development server',
      },
    ],
    components: {
      schemas: {
        Lead: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid', example: '550e8400-e29b-41d4-a716-446655440000' },
            name: { type: 'string', example: 'Alice Johnson' },
            email: { type: 'string', format: 'email', example: 'alice@example.com' },
            phone: { type: 'string', nullable: true, example: '+1-555-0101' },
            status: {
              type: 'string',
              enum: ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST'],
              example: 'NEW',
            },
            source: { type: 'string', nullable: true, example: 'Website' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Lead not found' },
            errors: { type: 'array', items: { type: 'object' } },
          },
        },
        BulkResult: {
          type: 'object',
          properties: {
            total: { type: 'integer', example: 3 },
            successful: { type: 'integer', example: 2 },
            failed: { type: 'integer', example: 1 },
            results: { type: 'array', items: { type: 'object' } },
          },
        },
      },
    },
    tags: [
      { name: 'Leads', description: 'Lead CRUD and status management' },
      { name: 'Bulk', description: 'Bulk create and update operations' },
      { name: 'System', description: 'Health check' },
    ],
  },
  apis: [
    './src/routes/*.ts',
    './dist/routes/*.js',
    './src/routes/index.ts',
    './dist/routes/index.js'
  ],
});

// ─── App ──────────────────────────────────────────────────────────────────────

const app = express();

// Security
app.use(helmet());
app.use(cors());

// Body parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use(requestLogger);

// ─── Placeholder: Auth middleware would go here ───────────────────────────────
// In a production system, you'd add JWT verification or API key validation:
//   app.use('/api/v1', authMiddleware);
// This is intentionally out of scope for this assessment.

// API routes
app.use('/api/v1', router);

// Swagger UI
app.use(
  '/api/docs',
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'Lead CRM API Docs',
  }),
);

// OpenAPI spec as JSON (useful for Postman import)
app.get('/api/docs.json', (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// 404 — unmatched routes
app.use((_req: Request, res: Response, _next: NextFunction) => {
  sendError(res, 404, 'Route not found');
});

// Centralized error handler (must be last)
app.use(errorHandler);

export default app;

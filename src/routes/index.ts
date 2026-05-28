/**
 * Root router — mounts all resource routers under /api/v1.
 *
 * Versioning the API prefix here means a future /api/v2 can coexist without
 * touching any existing route files.
 */

import { Router, Request, Response } from 'express';
import leadRoutes from './lead.routes';

const router = Router();

// ─── Health check ─────────────────────────────────────────────────────────────

/**
 * @openapi
 * /health:
 *   get:
 *     summary: Health check
 *     tags: [System]
 *     responses:
 *       200:
 *         description: Service is healthy
 */
router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? '1.0.0',
  });
});

// ─── Resource routers ─────────────────────────────────────────────────────────
router.use('/leads', leadRoutes);

export default router;

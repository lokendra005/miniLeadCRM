/**
 * HTTP server entry point.
 *
 * Separated from app.ts so the Express app can be imported in tests without
 * actually binding to a port.
 *
 * Startup sequence:
 *   1. Validate environment variables (happens on import of env.ts)
 *   2. Attempt Redis connection (gracefully optional)
 *   3. Start listening
 *   4. Handle graceful shutdown on SIGTERM/SIGINT
 */

import app from './app';
import { env } from './config/env';
import { connectRedis } from './config/redis';
import { prisma } from './config/database';
import { logger } from './utils/logger';

async function bootstrap(): Promise<void> {
  // Optional Redis connection — failure here is non-fatal
  await connectRedis();

  const server = app.listen(env.PORT, () => {
    logger.info(
      `🚀  Lead CRM API running on http://localhost:${env.PORT}`,
    );
    logger.info(
      `📚  Swagger docs at http://localhost:${env.PORT}/api/docs`,
    );
    logger.info(`🌍  Environment: ${env.NODE_ENV}`);
  });

  // ─── Graceful shutdown ─────────────────────────────────────────────────────

  async function shutdown(signal: string): Promise<void> {
    logger.info(`Received ${signal} — shutting down gracefully...`);

    server.close(async () => {
      await prisma.$disconnect();
      logger.info('Database disconnected. Goodbye! 👋');
      process.exit(0);
    });

    // Force exit if graceful shutdown takes too long
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000);
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});

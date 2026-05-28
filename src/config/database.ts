/**
 * Prisma client singleton.
 *
 * A single PrismaClient instance is reused across the entire application to
 * avoid exhausting database connection pools — particularly important in
 * development where module hot-reloading would otherwise create a new client
 * on every file save.
 */

import { PrismaClient } from '@prisma/client';
import { env } from './env';

const globalWithPrisma = global as typeof globalThis & {
  _prisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalWithPrisma._prisma ??
  new PrismaClient({
    log:
      env.NODE_ENV === 'development'
        ? ['query', 'info', 'warn', 'error']
        : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalWithPrisma._prisma = prisma;
}

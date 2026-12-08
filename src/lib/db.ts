import { PrismaPg } from '@prisma/adapter-pg';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { PrismaClient } from '@/generated/prisma/client';

// One client per process (survives hot reloads in development).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Prisma Postgres on Vercel provides a pooled URL for app traffic; the direct
 * DATABASE_URL (few connections) is kept for migrations and scripts.
 * node-postgres already treats sslmode=require as verify-full (certificate and
 * host are checked) but logs a warning on every cold start because that will
 * change in pg v9; stating verify-full keeps today's strict behaviour, quietly.
 */
function connectionString() {
  const url = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;
  return url?.replace(/([?&])sslmode=(?:prefer|require|verify-ca)(?=&|$)/, '$1sslmode=verify-full');
}

function createClient() {
  const pool = new Pool({
    connectionString: connectionString(),
    max: process.env.VERCEL ? 5 : 10,
  });
  // On Vercel (Fluid compute): close idle connections before an instance suspends. No-op elsewhere.
  attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;

export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

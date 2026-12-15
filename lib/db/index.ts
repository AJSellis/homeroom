import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import path from 'node:path';
import * as schema from './schema';
import { env } from '@/lib/env';

/**
 * One database handle for the whole app. With DATABASE_URL (Neon or any Postgres) we use postgres-js;
 * without it, an embedded Postgres (PGlite) in ./.data so the app runs locally with no setup.
 * Migrations run automatically on first start.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
const g = globalThis as unknown as { __hrDb?: Promise<DB> };

async function open(): Promise<DB> {
  const migrationsFolder = path.join(process.cwd(), 'lib/db/migrations');
  const url = env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const client = postgres(url, { prepare: false, max: Number(process.env.DB_POOL) || 5 });
    const d = drizzlePg(client, { schema, casing: 'snake_case' }) as unknown as DB;
    if (process.env.NEXT_PHASE !== 'phase-production-build') {
      const { migrate } = await import('drizzle-orm/postgres-js/migrator');
      const lock = postgres(url, { prepare: false, max: 1 });
      try {
        await lock`select pg_advisory_lock(484711)`;
        await migrate(drizzlePg(lock), { migrationsFolder });
        await seedIfEmpty(d);
      } finally {
        await lock`select pg_advisory_unlock(484711)`.catch(() => {});
        await lock.end();
      }
    }
    return d;
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const dir = env.PGLITE_DIR || path.join(process.cwd(), '.data/pglite');
  const fs = await import('node:fs');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema, casing: 'snake_case' });
  await migrate(db, { migrationsFolder });
  await seedIfEmpty(db as unknown as DB);
  return db as unknown as DB;
}

export function db(): Promise<DB> {
  if (!g.__hrDb) {
    g.__hrDb = open().catch((e) => {
      g.__hrDb = undefined;
      throw e;
    });
  }
  return g.__hrDb;
}

async function seedIfEmpty(d: DB) {
  const { STARTER_PLACES } = await import('./starter');
  const have = await d.select({ id: schema.places.id }).from(schema.places).limit(1);
  if (have.length) return;
  await d.insert(schema.places).values(STARTER_PLACES);
}

export { schema };

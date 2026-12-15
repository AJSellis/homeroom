/** Run migrations against DATABASE_URL (Supabase or any Postgres). */
import 'dotenv/config';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Set DATABASE_URL first.');
  const client = postgres(url, { max: 1, prepare: false });
  await migrate(drizzle(client), { migrationsFolder: 'lib/db/migrations' });
  await client.end();
  console.log('Migrations applied.');
}
main().catch((e) => { console.error(e); process.exit(1); });

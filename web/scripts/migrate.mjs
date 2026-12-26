// Applies db/migrations/*.sql in order. Usage: node scripts/migrate.mjs
// Reads DATABASE_URL (or DIRECT_URL, preferred for migrations) from the environment or .env.local.
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { loadEnv } from './env.mjs';

loadEnv();
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) throw new Error('Set DIRECT_URL or DATABASE_URL');

const sql = postgres(url, { max: 1, onnotice: () => {} });
const dir = path.join(import.meta.dirname, '..', 'db', 'migrations');

await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (done.has(file)) continue;
  const text = fs.readFileSync(path.join(dir, file), 'utf8');
  await sql.begin(async (tx) => {
    await tx.unsafe(text);
    await tx`insert into schema_migrations (name) values (${file})`;
  });
  console.log('applied', file);
}
console.log('migrations up to date');
await sql.end();

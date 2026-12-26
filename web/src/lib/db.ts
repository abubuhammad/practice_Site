import "server-only";
import postgres from "postgres";

declare global {
  var __sql: postgres.Sql | undefined;
}

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, {
    // Supabase's transaction pooler (port 6543) does not support prepared statements.
    prepare: !/:6543\//.test(url),
    max: Number(process.env.DB_POOL_SIZE || 3),
    idle_timeout: 20,
    onnotice: () => {},
  });
}

export const sql: postgres.Sql = globalThis.__sql ?? (globalThis.__sql = create());

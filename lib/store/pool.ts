import { Pool, types } from "pg";
import { requireDatabaseUrl } from "@/lib/env";

// Return Postgres DATE (OID 1082) as raw YYYY-MM-DD strings without UTC Date conversion
types.setTypeParser(1082, (val: string) => val);

declare global {
  var __tripsplitPool: Pool | undefined;
}

function normalizeConnectionString(raw: string, isLocal: boolean): string {
  if (isLocal) return raw;
  try {
    const parsed = new URL(raw);
    // pg v8.x treats sslmode=require as verify-full and rejects Supabase's pooler chain
    parsed.searchParams.delete("sslmode");
    parsed.searchParams.delete("uselibpqcompat");
    return parsed.toString();
  } catch {
    return raw;
  }
}

export function getPool(): Pool {
  if (globalThis.__tripsplitPool) {
    return globalThis.__tripsplitPool;
  }

  const rawUrl = requireDatabaseUrl();
  const isLocal =
    rawUrl.includes("localhost") || rawUrl.includes("127.0.0.1");
  const connectionString = normalizeConnectionString(rawUrl, isLocal);

  const pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 8000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  globalThis.__tripsplitPool = pool;
  return pool;
}

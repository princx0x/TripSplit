import { Pool, types } from "pg";
import { requireDatabaseUrl } from "@/lib/env";

// Return Postgres DATE (OID 1082) as raw YYYY-MM-DD strings without UTC Date conversion
types.setTypeParser(1082, (val: string) => val);

declare global {
  var __tripsplitPool: Pool | undefined;
}

export function getPool(): Pool {
  if (globalThis.__tripsplitPool) {
    return globalThis.__tripsplitPool;
  }

  const connectionString = requireDatabaseUrl();
  const isLocal =
    connectionString.includes("localhost") ||
    connectionString.includes("127.0.0.1");

  const pool = new Pool({
    connectionString,
    max: 5,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  globalThis.__tripsplitPool = pool;
  return pool;
}

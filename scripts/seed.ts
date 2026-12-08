import fs from "node:fs";
import path from "node:path";
import { DEMO_TRIP_ID } from "../lib/store/constants";
import { insertDemoTripInTx, resetDemoTrip } from "../lib/store/db";
import { getPool } from "../lib/store/pool";

function loadEnvFile(filename: string) {
  const fullPath = path.join(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvFile(".env.local");
  loadEnvFile(".env");

  const forceReset = process.argv.includes("--reset");
  const pool = getPool();

  if (forceReset) {
    await resetDemoTrip();
    console.log(`Reset demo trip (${DEMO_TRIP_ID}) successfully.`);
    await pool.end();
    return;
  }

  const existing = await pool.query(
    `select id from trips where id = $1 limit 1`,
    [DEMO_TRIP_ID]
  );

  if (existing.rows.length > 0) {
    console.log(
      `Demo trip (${DEMO_TRIP_ID}) already exists. Skipping (pass --reset to overwrite).`
    );
    await pool.end();
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await insertDemoTripInTx(client);
    await client.query("COMMIT");
    console.log(`Seeded demo trip (${DEMO_TRIP_ID}) successfully.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

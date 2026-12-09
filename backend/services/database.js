import pg from "pg";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const { Pool } = pg;

const configPath = join(
  homedir(),
  ".config",
  "sgisb-system-monitor",
  "database.json"
);

const config = JSON.parse(
  readFileSync(configPath, "utf8")
);

export const pool = new Pool({
  ...config,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
  application_name: "sugihara-system-monitor"
});

pool.on("error", error => {
  console.error(
    "[DATABASE POOL ERROR]",
    error.message
  );
});

export async function checkDatabase() {
  const result = await pool.query(`
    SELECT
      current_database() AS database,
      current_user AS username,
      NOW() AS timestamp
  `);

  return result.rows[0];
}

export async function closeDatabase() {
  await pool.end();
}

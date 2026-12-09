import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const require = createRequire(
  new URL("../../backend/package.json", import.meta.url)
);

const { Pool } = require("pg");

const TEST_DATABASE = "system_monitor_incident_test";

const config = JSON.parse(
  readFileSync(
    join(
      homedir(),
      ".config",
      "sgisb-system-monitor",
      "database.json"
    ),
    "utf8"
  )
);

export async function createTestPool() {

  const pool = new Pool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,

    database: TEST_DATABASE,

    max: 2,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,

    application_name: "incident-management-test"
  });

  try {

    const result = await pool.query(`
      SELECT current_database() AS database,
             current_user AS username
    `);

    const info = result.rows[0];

    if (info.database !== TEST_DATABASE) {
      throw new Error("Unsafe database connection");
    }

    return pool;

  } catch (error) {

    await pool.end();

    throw error;
  }
}

export async function transaction(pool, callback) {

  const client = await pool.connect();

  try {

    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("COMMIT");

    return result;

  } catch (error) {

    await client.query("ROLLBACK");

    throw error;

  } finally {

    client.release();
  }
}

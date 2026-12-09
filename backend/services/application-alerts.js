import {
  persistApplicationIncidents
} from "./incidents/production-engine.mjs";

import { randomUUID } from "node:crypto";
import { pool } from "./database.js";
import { getApplications } from "./kuma.js";

import {
  evaluateApplicationAlerts
} from "./application-alert-rules.js";

let collecting = false;

export async function collectApplicationAlerts() {
  if (collecting) return;

  collecting = true;

  let client;

  try {
    let applications = null;

    try {
      const result = await getApplications();

      if (result.connected) {
        applications = result.applications;
      }
    } catch {
      console.warn(
        "[APPLICATION ALERTS] Kuma unavailable"
      );
    }

    client = await pool.connect();

    await client.query("BEGIN");

    await client.query(`
      INSERT INTO application_monitoring_state (
        state_key, state
      )
      VALUES ('kuma', '{}')
      ON CONFLICT (state_key) DO NOTHING
    `);

    const result = await client.query(`
      SELECT state
      FROM application_monitoring_state
      WHERE state_key = 'kuma'
      FOR UPDATE
    `);

    const { state, alerts } =
      evaluateApplicationAlerts(
        result.rows[0].state,
        applications
      );

    await persistApplicationIncidents(
      client,
      state,
      applications,
      new Date().toISOString()
    );

    await client.query(`
      UPDATE application_monitoring_state
      SET state = $1::jsonb,
          updated_at = NOW()
      WHERE state_key = 'kuma'
    `, [JSON.stringify(state)]);

    await client.query("COMMIT");

    console.log(
      `[APPLICATION ALERTS] ` +
      `${applications?.length ?? 0} applications | ` +
      `${alerts.length} new notifications`
    );

  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error(
      "[APPLICATION ALERT ERROR]",
      error.message
    );

  } finally {
    client?.release();
    collecting = false;
  }
}

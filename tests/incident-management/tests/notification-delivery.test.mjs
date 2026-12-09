import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  createTestPool
} from "../test-database.mjs";

import {
  persistObservation
} from "../../../backend/services/incidents/production-engine.mjs";

test("Transactional intelligent notification delivery", async () => {

  const pool = await createTestPool();
  const client = await pool.connect();

  const sourceId = `delivery-test-${randomUUID()}`;

  let minute = 0;

  try {

    await client.query("BEGIN");

    // Isolated notification fixture.
    // No production notifications can be written.

    await client.query(`
      CREATE TEMP TABLE notifications (
        id UUID PRIMARY KEY,
        device_id TEXT,
        device_name TEXT NOT NULL,
        type TEXT NOT NULL,
        message TEXT NOT NULL,
        read BOOLEAN NOT NULL DEFAULT FALSE,
        timestamp TIMESTAMPTZ NOT NULL,
        source TEXT NOT NULL,
        source_id TEXT
      ) ON COMMIT DROP
    `);

    async function push(value) {

      minute++;

      return persistObservation(
        client,
        {
          kind: "metric",
          device_id: sourceId,
          device_name: "Delivery Test",
          metric: "cpu",
          value,
          valid: true,
          timestamp: new Date(
            Date.UTC(2026, 11, 9, 0, minute)
          ).toISOString()
        }
      );
    }

    await push(50);
    await push(85);
    await push(98);

    for (const value of [
      94, 97, 93, 99, 94
    ]) {
      await push(value);
    }

    await push(70);
    await push(70);
    await push(70);

    const notifications = await client.query(`
      SELECT type
      FROM notifications
      ORDER BY timestamp
    `);

    assert.deepEqual(
      notifications.rows.map(r => r.type),
      ["warning", "critical", "recovery"]
    );

    const links = await client.query(`
      SELECT COUNT(*)::int AS total
      FROM incident_events
      WHERE notification_id IN (
        SELECT id FROM notifications
      )
    `);

    assert.equal(links.rows[0].total, 3);

    console.log(
      "PASS: Only meaningful notifications generated"
    );

    console.log(
      "PASS: Incident events linked to notifications"
    );

    const cursor = await client.query(`
      SELECT healthy
      FROM incident_observation_state
      WHERE source_id = $1
    `, [sourceId]);

    assert.equal(cursor.rows[0].healthy, true);

    console.log(
      "PASS: Durable healthy observation saved"
    );

    await client.query("SAVEPOINT delivery_failure");

    await push(98);

    await client.query(
      "ROLLBACK TO SAVEPOINT delivery_failure"
    );

    const afterRollback = await client.query(`
      SELECT COUNT(*)::int AS total
      FROM notifications
    `);

    assert.equal(
      afterRollback.rows[0].total,
      3
    );

    const open = await client.query(`
      SELECT COUNT(*)::int AS total
      FROM incidents
      WHERE source_id = $1
        AND status = 'open'
    `, [sourceId]);

    assert.equal(open.rows[0].total, 0);

    console.log(
      "PASS: Incident and notification rollback together"
    );

  } finally {

    try {
      await client.query("ROLLBACK");
    } finally {
      client.release();
      await pool.end();
    }
  }
});

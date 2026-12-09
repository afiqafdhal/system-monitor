import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  createTestPool,
  transaction
} from "../test-database.mjs";

import {
  evaluateMetricIncident
} from "../metric-engine.mjs";

import {
  loadLatestIncident,
  saveIncident
} from "../incident-store.mjs";

test("Persistent incident lifecycle", async () => {

  let pool = await createTestPool();

  const sourceId = `simulation-${randomUUID()}`;

  let minute = 0;
  let incidentId;
  let firstDetected;

  async function observe(value, valid = true) {

    minute++;

    return transaction(pool, async client => {

      // Serialize observations for this incident key.

      await client.query(`
        SELECT pg_advisory_xact_lock(
          hashtextextended($1, 0)
        )
      `, [`hardware:${sourceId}:cpu`]);

      const previous = await loadLatestIncident(
        client,
        "hardware",
        sourceId,
        "cpu"
      );

      const result = evaluateMetricIncident(
        previous,
        {
          device_id: sourceId,
          device_name: "Persistence Simulation",
          metric: "cpu",
          value,
          valid,
          start_verified: true,
          timestamp: new Date(
            Date.UTC(2026, 11, 9, 0, minute)
          ).toISOString()
        }
      );

      if (result.incident && !result.ignored) {

        await saveIncident(
          client,
          result.incident,
          result.events
        );
      }

      return result;
    });
  }

  async function load() {

    return loadLatestIncident(
      pool,
      "hardware",
      sourceId,
      "cpu"
    );
  }

  try {

    // 1. Create and persist warning incident.

    await observe(85);

    let incident = await load();

    assert.equal(incident.status, "open");
    assert.equal(incident.current_severity, "warning");

    incidentId = incident.id;

    firstDetected =
      new Date(incident.first_detected_at).toISOString();

    console.log("PASS: Incident persisted");

    // 2. Escalate without changing identity.

    await observe(98);

    incident = await load();

    assert.equal(incident.id, incidentId);
    assert.equal(incident.current_severity, "critical");
    assert.equal(incident.peak_severity, "critical");
    assert.equal(incident.peak_value, 98);

    console.log("PASS: Severity and peak reading persisted");

    // 3. Save partial recovery.

    await observe(70);

    incident = await load();

    assert.equal(incident.recovery_samples, 1);

    // 4. Disconnect and reconnect.

    await pool.end();

    pool = await createTestPool();

    incident = await load();

    assert.equal(incident.id, incidentId);

    assert.equal(
      new Date(
        incident.first_detected_at
      ).toISOString(),
      firstDetected
    );

    assert.equal(incident.recovery_samples, 1);

    console.log("PASS: State restored after reconnection");

    // 5. Continue recovery confirmation.

    await observe(72);

    incident = await load();

    assert.equal(incident.status, "open");
    assert.equal(incident.recovery_samples, 2);

    await observe(73);

    incident = await load();

    assert.equal(incident.id, incidentId);
    assert.equal(incident.status, "recovered");
    assert.ok(incident.recovered_at);

    console.log("PASS: Recovery persisted");

    // 6. Verify lifecycle events.

    const events = await pool.query(`
      SELECT event_type
      FROM incident_events
      WHERE incident_id = $1
      ORDER BY timestamp
    `, [incidentId]);

    assert.deepEqual(
      events.rows.map(r => r.event_type),
      ["detected", "escalated", "recovered"]
    );

    console.log("PASS: Lifecycle event history correct");

    // 7. Create a new incident.

    await observe(85);

    incident = await load();

    assert.notEqual(incident.id, incidentId);
    assert.equal(incident.status, "open");

    console.log("PASS: New incident identity after recovery");

    // 8. Verify rollback protection.

    const beforeRollback = await load();

    await assert.rejects(
      transaction(pool, async client => {

        const result = evaluateMetricIncident(
          beforeRollback,
          {
            device_id: sourceId,
            device_name: "Persistence Simulation",
            metric: "cpu",
            value: 99,
            valid: true,
            timestamp: new Date(
              Date.parse(
                beforeRollback.last_observed_at
              ) + 60000
            ).toISOString()
          }
        );

        await saveIncident(
          client,
          result.incident,
          result.events
        );

        throw new Error("Simulated transaction failure");
      }),
      /Simulated transaction failure/
    );

    incident = await load();

    assert.equal(
      incident.current_severity,
      beforeRollback.current_severity
    );

    const rolledBackEvents = await pool.query(`
      SELECT COUNT(*)::int AS total
      FROM incident_events
      WHERE incident_id = $1
    `, [incident.id]);

    assert.equal(rolledBackEvents.rows[0].total, 1);

    console.log("PASS: Incident and event rollback");

    // 9. Reject outdated persistence updates.

    await observe(86);

    incident = await load();

    const outdated = {
      ...incident,
      current_severity: "critical",
      peak_severity: "critical",
      last_observed_at: new Date(
        incident.first_detected_at
      ).toISOString(),
      last_confirmed_at: new Date(
        incident.first_detected_at
      ).toISOString()
    };

    const rejected = await transaction(
      pool,
      client => saveIncident(
        client,
        outdated,
        [{
          id: randomUUID(),
          incident_id: incident.id,
          event_type: "escalated",
          severity: "critical",
          message: "Outdated simulation",
          timestamp: outdated.last_observed_at
        }]
      )
    );

    assert.equal(rejected.saved, false);

    incident = await load();

    assert.equal(incident.current_severity, "warning");

    const finalEvents = await pool.query(`
      SELECT COUNT(*)::int AS total
      FROM incident_events
      WHERE incident_id = $1
    `, [incident.id]);

    assert.equal(finalEvents.rows[0].total, 1);

    console.log("PASS: Outdated updates and events rejected");

  } finally {

    // Remove only records created by this test.

    try {

      await transaction(pool, async client => {

        await client.query(`
          DELETE FROM incident_events
          WHERE incident_id IN (
            SELECT id
            FROM incidents
            WHERE source_id = $1
          )
        `, [sourceId]);

        await client.query(`
          DELETE FROM incidents
          WHERE source_id = $1
        `, [sourceId]);
      });

      console.log("PASS: Simulation records cleaned");

    } finally {

      await pool.end();
    }
  }
});

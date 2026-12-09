import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import {
  evaluateStatusIncident
} from "../status-engine.mjs";

import {
  deviceObservations,
  applicationObservation,
  integrationObservation
} from "../observation-adapters.mjs";

import {
  processIncidentObservation
} from "../incident-processor.mjs";

import {
  createTestPool,
  transaction
} from "../test-database.mjs";

function simulator(
  source = "hardware",
  category = "connectivity",
  issueKey = "connection"
) {

  let incident = null;
  let minute = 0;

  const notifications = [];

  function push(condition) {

    minute++;

    const result = evaluateStatusIncident(
      incident,
      {
        source,
        source_id: "simulation",
        source_name: "Simulation",

        category,
        issue_key: issueKey,
        condition,
        message: condition,

        timestamp: new Date(
          Date.UTC(2026, 11, 9, 0, minute)
        ).toISOString(),

        start_verified: true
      }
    );

    incident = result.incident;

    notifications.push(
      ...result.events
        .filter(e => e.notification_type)
        .map(e => e.notification_type)
    );

    return result;
  }

  return {
    push,
    notifications,
    get incident() {
      return incident;
    }
  };
}

test("Connectivity incident lifecycle", () => {

  const s = simulator();

  s.push("warning");

  const id = s.incident.id;

  s.push("critical");
  s.push("critical");
  s.push("critical");

  assert.equal(s.incident.id, id);

  s.push("healthy");

  assert.equal(s.incident.status, "recovered");

  assert.deepEqual(
    s.notifications,
    ["warning", "critical", "recovery"]
  );
});

test("Service outage does not recover when device disappears", () => {

  const s = simulator(
    "hardware",
    "service",
    "service:station3.service"
  );

  s.push("critical");
  s.push("unknown");

  assert.equal(s.incident.status, "open");
  assert.equal(s.incident.confirmed, false);

  s.push("critical");

  assert.equal(s.incident.confirmed, true);

  assert.deepEqual(
    s.notifications,
    ["critical"]
  );

  s.push("healthy");

  assert.equal(s.incident.status, "recovered");
});

test("Application pending and maintenance preserve failure", () => {

  const s = simulator(
    "application",
    "application",
    "endpoint"
  );

  s.push("critical");
  s.push("unknown");
  s.push("unknown");

  assert.equal(s.incident.status, "open");

  s.push("healthy");

  assert.deepEqual(
    s.notifications,
    ["critical", "recovery"]
  );
});

test("Unknown status cannot invent an incident", () => {

  const s = simulator();

  s.push("unknown");

  assert.equal(s.incident, null);
  assert.equal(s.notifications.length, 0);
});

test("Offline device adapter masks stale metrics and services", () => {

  const observations = deviceObservations(
    {
      id: "rfid3",
      name: "RFID Station 3",
      expectedServices: ["station3.service"]
    },
    {
      status: "unreachable",
      metrics_stale: true,
      checked_at: "2026-12-09T04:00:00Z",
      consecutive_failures: 3000,

      metrics: {
        cpu_percent: 15,

        services: {
          "station3.service": "active"
        }
      }
    }
  );

  assert.equal(
    observations.find(
      x => x.issue_key === "connection"
    ).condition,
    "critical"
  );

  assert.equal(
    observations.find(
      x => x.metric === "cpu"
    ).valid,
    false
  );

  assert.equal(
    observations.find(
      x => x.category === "service"
    ).condition,
    "unknown"
  );
});

test("Application monitoring outage cannot report recovery", () => {

  const sample = applicationObservation(
    {
      id: 5,
      name: "Test Application",
      status: "up"
    },
    "2026-12-09T04:00:00Z",
    false
  );

  assert.equal(sample.condition, "unknown");
});

test("Integration failure threshold is respected", () => {

  const timestamp = "2026-12-09T04:00:00Z";

  assert.equal(
    integrationObservation(
      {
        failures: 2,
        integrationAlert: false
      },
      timestamp
    ).condition,
    "unknown"
  );

  assert.equal(
    integrationObservation(
      {
        failures: 3,
        integrationAlert: true
      },
      timestamp
    ).condition,
    "warning"
  );

  assert.equal(
    integrationObservation(
      {
        failures: 0,
        integrationAlert: false
      },
      timestamp
    ).condition,
    "healthy"
  );
});

test("Concurrent duplicate observations create one incident", async () => {

  const pool = await createTestPool();

  const sourceId = `simulation-${randomUUID()}`;

  const observation = {
    kind: "metric",
    device_id: sourceId,
    device_name: "Concurrent Simulation",
    metric: "cpu",
    value: 98,
    valid: true,
    timestamp: "2026-12-09T04:00:00Z",
    start_verified: true
  };

  try {

    await Promise.all([
      transaction(
        pool,
        client => processIncidentObservation(
          client,
          observation
        )
      ),

      transaction(
        pool,
        client => processIncidentObservation(
          client,
          observation
        )
      )
    ]);

    const result = await pool.query(`
      SELECT COUNT(*)::int AS total
      FROM incidents
      WHERE source_id = $1
    `, [sourceId]);

    assert.equal(result.rows[0].total, 1);

    const events = await pool.query(`
      SELECT COUNT(*)::int AS total
      FROM incident_events
      WHERE incident_id IN (
        SELECT id FROM incidents
        WHERE source_id = $1
      )
    `, [sourceId]);

    assert.equal(events.rows[0].total, 1);

  } finally {

    try {

      await transaction(pool, async client => {

        await client.query(`
          DELETE FROM incident_events
          WHERE incident_id IN (
            SELECT id FROM incidents
            WHERE source_id = $1
          )
        `, [sourceId]);

        await client.query(`
          DELETE FROM incidents
          WHERE source_id = $1
        `, [sourceId]);
      });

    } finally {

      await pool.end();
    }
  }
});

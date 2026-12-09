import test from "node:test";
import assert from "node:assert/strict";

import {
  evaluateMetricIncident
} from "../metric-engine.mjs";

function simulate(metric = "cpu") {

  let incident = null;
  let minute = 0;

  const events = [];

  function push(
    value,
    valid = true,
    advance = 1
  ) {

    minute += advance;

    const sample = {
      device_id: "simulation-device",
      device_name: "Simulation Device",
      metric,
      timestamp: new Date(
        Date.UTC(2026, 11, 9, 0, minute)
      ).toISOString(),
      value,
      valid,
      start_verified: true
    };

    const result =
      evaluateMetricIncident(incident, sample);

    incident = result.incident;
    events.push(...result.events);

    return result;
  }

  return {
    push,
    events,
    get incident() {
      return incident;
    },
    get notifications() {
      return events
        .filter(e => e.notification_type)
        .map(e => e.notification_type);
    }
  };
}

test("Normal readings do not create incidents", () => {

  const sim = simulate();

  sim.push(40);
  sim.push(79.9);

  assert.equal(sim.incident, null);
  assert.equal(sim.events.length, 0);
});

test("CPU warning opens one incident", () => {

  const sim = simulate();

  sim.push(85);

  const id = sim.incident.id;

  sim.push(87);
  sim.push(89);

  assert.equal(sim.incident.id, id);
  assert.equal(sim.incident.observation_count, 3);

  assert.deepEqual(
    sim.notifications,
    ["warning"]
  );
});

test("Threshold fluctuations do not repeat alerts", () => {

  const sim = simulate();

  for (const value of [
    85, 98, 94, 97, 93, 99, 94
  ]) {
    sim.push(value);
  }

  assert.equal(
    sim.incident.current_severity,
    "critical"
  );

  assert.equal(sim.incident.peak_value, 99);

  assert.deepEqual(
    sim.notifications,
    ["warning", "critical"]
  );
});

test("Three valid readings confirm recovery", () => {

  const sim = simulate();

  sim.push(98);

  sim.push(74);
  sim.push(72);

  assert.equal(sim.incident.status, "open");

  sim.push(70);

  assert.equal(sim.incident.status, "recovered");

  assert.deepEqual(
    sim.notifications,
    ["critical", "recovery"]
  );
});

test("Invalid readings interrupt recovery", () => {

  const sim = simulate();

  sim.push(85);
  sim.push(70);
  sim.push(70);

  sim.push(null, false);

  assert.equal(sim.incident.confirmed, false);
  assert.equal(sim.incident.recovery_samples, 0);

  sim.push(70);

  assert.equal(sim.incident.status, "open");
  assert.equal(sim.incident.recovery_samples, 1);
});

test("Missing intervals interrupt recovery", () => {

  const sim = simulate();

  sim.push(85);
  sim.push(70);
  sim.push(70);

  // Three-minute recording gap.
  sim.push(70, true, 3);

  assert.equal(sim.incident.status, "open");
  assert.equal(sim.incident.recovery_samples, 1);
});

test("Duplicate samples cannot advance recovery", () => {

  const sim = simulate();

  sim.push(85);
  sim.push(70);

  const result = sim.push(70, true, 0);

  assert.equal(result.ignored, true);
  assert.equal(sim.incident.recovery_samples, 1);
});

test("Confirmed downgrade is silent", () => {

  const sim = simulate();

  sim.push(98);

  sim.push(85);
  sim.push(86);
  sim.push(87);

  assert.equal(
    sim.incident.current_severity,
    "warning"
  );

  assert.equal(
    sim.incident.peak_severity,
    "critical"
  );

  assert.deepEqual(
    sim.notifications,
    ["critical"]
  );
});

test("Genuine re-escalation generates an alert", () => {

  const sim = simulate();

  sim.push(98);

  sim.push(85);
  sim.push(85);
  sim.push(85);

  sim.push(98);

  assert.deepEqual(
    sim.notifications,
    ["critical", "critical"]
  );
});

test("New incident allowed after recovery", () => {

  const sim = simulate();

  sim.push(85);

  const firstId = sim.incident.id;

  sim.push(70);
  sim.push(70);
  sim.push(70);

  sim.push(85);

  assert.notEqual(
    sim.incident.id,
    firstId
  );

  assert.equal(sim.incident.status, "open");
});

test("Temperature hysteresis prevents flapping", () => {

  const sim = simulate("temperature");

  for (const value of [
    70.5, 69.8, 71, 69.5, 70.2
  ]) {
    sim.push(value);
  }

  assert.equal(sim.incident.status, "open");

  assert.deepEqual(
    sim.notifications,
    ["warning"]
  );

  sim.push(66);
  sim.push(65);
  sim.push(66);

  assert.equal(sim.incident.status, "recovered");

  assert.deepEqual(
    sim.notifications,
    ["warning", "recovery"]
  );
});

test("Serialized incident state survives restoration", () => {

  const sim = simulate();

  sim.push(85);
  sim.push(70);

  const saved = JSON.parse(
    JSON.stringify(sim.incident)
  );

  const result = evaluateMetricIncident(
    saved,
    {
      device_id: saved.source_id,
      device_name: saved.source_name,
      metric: saved.issue_key,
      timestamp: new Date(
        Date.parse(saved.last_observed_at) + 60000
      ).toISOString(),
      value: 70,
      valid: true
    }
  );

  assert.equal(result.incident.id, saved.id);
  assert.equal(result.incident.recovery_samples, 2);
});

test("Existing incident start is not falsely verified", () => {

  const result = evaluateMetricIncident(
    null,
    {
      device_id: "existing-device",
      device_name: "Existing Device",
      metric: "cpu",
      value: 98,
      valid: true,
      timestamp: "2026-12-09T04:00:00Z"
    }
  );

  assert.equal(
    result.incident.start_verified,
    false
  );
});

test("Out-of-order samples are ignored", () => {

  const sim = simulate();

  sim.push(85);
  sim.push(70);

  const result = sim.push(70, true, -1);

  assert.equal(result.ignored, true);
  assert.equal(sim.incident.recovery_samples, 1);
});

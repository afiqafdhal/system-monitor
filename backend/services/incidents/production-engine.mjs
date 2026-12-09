import { randomUUID } from "node:crypto";

import { RULES } from "./metric-engine.mjs";

import {
  processIncidentObservation
} from "./incident-processor.mjs";

import {
  loadLatestIncident,
  saveIncident
} from "./incident-store.mjs";

import {
  deviceObservations,
  applicationObservation,
  integrationObservation
} from "./observation-adapters.mjs";

function identity(observation) {

  return observation.kind === "metric"
    ? [
        "hardware",
        observation.device_id,
        observation.metric
      ]
    : [
        observation.source,
        observation.source_id,
        observation.issue_key
      ];
}

function healthyObservation(o) {

  if (o.kind === "metric") {

    return o.valid === true &&
      Number.isFinite(o.value) &&
      o.value < RULES[o.metric].warning &&
      (
        RULES[o.metric].unit !== "%" ||
        o.value >= 0
      );
  }

  return o.condition === "healthy";
}

async function writeIncidentNotification(
  client,
  incident,
  event
) {

  if (!event.notification_type) return;

  const notificationId = randomUUID();

  await client.query(`
    INSERT INTO notifications (
      id,
      device_id,
      device_name,
      type,
      message,
      read,
      timestamp,
      source,
      source_id
    )
    VALUES (
      $1,$2,$3,$4,$5,FALSE,$6,$7,$8
    )
  `, [
    notificationId,

    incident.source === "hardware"
      ? incident.source_id
      : null,

    incident.source_name,

    event.notification_type,
    event.message,
    event.timestamp,

    incident.source,
    incident.source_id
  ]);

  await client.query(`
    UPDATE incident_events
    SET notification_id = $2
    WHERE id = $1
  `, [
    event.id,
    notificationId
  ]);
}

export async function persistObservation(
  client,
  observation
) {

  const keys = identity(observation);

  const timestamp = Date.parse(
    observation.timestamp
  );

  if (!Number.isFinite(timestamp)) {
    throw new Error("Invalid observation timestamp");
  }

  await client.query(`
    SELECT pg_advisory_xact_lock(
      hashtextextended($1, 0)
    )
  `, [
    JSON.stringify(keys)
  ]);

  const previous = await client.query(`
    SELECT last_observed_at, healthy
    FROM incident_observation_state
    WHERE source = $1
      AND source_id = $2
      AND issue_key = $3
  `, keys);

  const cursor = previous.rows[0];

  if (
    cursor &&
    timestamp <= Date.parse(cursor.last_observed_at)
  ) {

    return {
      ignored: true,
      events: []
    };
  }

  const result = await processIncidentObservation(
    client,
    {
      ...observation,

      start_verified: Boolean(
        cursor?.healthy &&
        timestamp -
          Date.parse(cursor.last_observed_at)
          <= 90000
      )
    }
  );

  // Preserve a previously reported condition
  // when the first available observation is unknown.

  if (
    !cursor &&
    !result.incident &&
    observation.last_known
  ) {

    const existing = await loadLatestIncident(
      client,
      ...keys
    );

    if (!existing) {

      const legacy = observation.last_known;

      const incident = {

        id: randomUUID(),

        source: keys[0],
        source_id: keys[1],
        issue_key: keys[2],

        source_name:
          observation.device_name ||
          observation.source_name,

        category:
          observation.kind === "metric"
            ? "hardware"
            : observation.category,

        status: "open",

        current_severity: legacy.type,
        peak_severity: legacy.type,

        message: legacy.message,

        first_detected_at: observation.timestamp,
        last_observed_at: observation.timestamp,

        last_confirmed_at: null,
        recovered_at: null,

        confirmed: false,
        start_verified: false,

        recovery_samples: 0,
        observation_count: 1,

        latest_value: null,
        peak_value: null,
        unit: null,

        metadata: {
          imported_last_known: true
        }
      };

      await saveIncident(
        client,
        incident,
        [{
          id: randomUUID(),
          incident_id: incident.id,
          event_type: "unverified",
          severity: incident.current_severity,
          message: incident.message,
          timestamp: observation.timestamp
        }]
      );
    }
  }

  if (result.incident && !result.ignored) {

    for (const event of result.events || []) {

      await writeIncidentNotification(
        client,
        result.incident,
        event
      );
    }
  }

  await client.query(`
    INSERT INTO incident_observation_state (
      source,
      source_id,
      issue_key,
      last_observed_at,
      healthy
    )
    VALUES ($1,$2,$3,$4,$5)

    ON CONFLICT (
      source, source_id, issue_key
    )
    DO UPDATE SET
      last_observed_at =
        EXCLUDED.last_observed_at,

      healthy =
        EXCLUDED.healthy

    WHERE incident_observation_state.last_observed_at
      < EXCLUDED.last_observed_at
  `, [
    ...keys,
    observation.timestamp,
    healthyObservation(observation)
  ]);

  return result;
}

export async function persistDeviceIncidents(
  client,
  device,
  result,
  monitoringState
) {

  const existingIssues = new Map(
    monitoringState?.active_issues || []
  );

  for (const observation of deviceObservations(
    device,
    result
  )) {

    const key =
      observation.metric ||
      observation.issue_key;

    const unknown =
      observation.kind === "metric"
        ? !observation.valid
        : observation.condition === "unknown";

    const previous = existingIssues.get(key);

    if (
      unknown &&
      previous &&
      ["warning", "critical"].includes(previous.type)
    ) {
      observation.last_known = previous;
    }

    await persistObservation(
      client,
      observation
    );
  }
}

export async function persistApplicationIncidents(
  client,
  state,
  applications,
  timestamp
) {

  const available =
    Array.isArray(applications) &&
    applications.length > 0 &&
    state.failures === 0 &&
    !state.integrationAlert;

  const current = new Map(
    (applications || []).map(app => [
      String(app.id),
      app
    ])
  );

  for (const [id, old] of Object.entries(
    state.monitors || {}
  )) {

    const actual = current.get(id);

    const observation = applicationObservation(
      {
        ...(actual || old),
        id
      },
      timestamp,
      available && Boolean(actual)
    );

    if (
      observation.condition === "unknown" &&
      old.activeFailure
    ) {

      observation.last_known = {
        type: "critical",
        message:
          "Application endpoint was not responding"
      };
    }

    await persistObservation(
      client,
      observation
    );
  }

  await persistObservation(
    client,
    integrationObservation(
      state,
      timestamp
    )
  );
}

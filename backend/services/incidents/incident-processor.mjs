import {
  evaluateMetricIncident
} from "./metric-engine.mjs";

import {
  evaluateStatusIncident
} from "./status-engine.mjs";

import {
  loadLatestIncident,
  saveIncident
} from "./incident-store.mjs";

export async function processIncidentObservation(
  client,
  observation
) {

  const metric = observation.kind === "metric";

  const source = metric
    ? "hardware"
    : observation.source;

  const sourceId = metric
    ? observation.device_id
    : observation.source_id;

  const issueKey = metric
    ? observation.metric
    : observation.issue_key;

  // Caller must use a database transaction.
  // Serialize competing writes for the same incident.

  await client.query(`
    SELECT pg_advisory_xact_lock(
      hashtextextended($1, 0)
    )
  `, [
    JSON.stringify([source, sourceId, issueKey])
  ]);

  const previous = await loadLatestIncident(
    client,
    source,
    sourceId,
    issueKey
  );

  const result = metric
    ? evaluateMetricIncident(previous, observation)
    : evaluateStatusIncident(previous, observation);

  if (!result.incident || result.ignored) {
    return result;
  }

  const saved = await saveIncident(
    client,
    result.incident,
    result.events
  );

  if (!saved.saved) {
    return {
      incident: previous,
      events: [],
      ignored: true
    };
  }

  return result;
}

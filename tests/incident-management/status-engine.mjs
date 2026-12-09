import { randomUUID } from "node:crypto";

const VALID_STATES = [
  "healthy",
  "warning",
  "critical",
  "unknown"
];

const SOURCE_CATEGORIES = {
  hardware: ["connectivity", "service"],
  application: ["application"],
  integration: ["integration"]
};

export function evaluateStatusIncident(previous, sample) {

  const time = Date.parse(sample.timestamp);

  if (
    !Number.isFinite(time) ||
    !sample.source_id ||
    !sample.source_name ||
    !sample.issue_key ||
    !VALID_STATES.includes(sample.condition) ||
    !SOURCE_CATEGORIES[sample.source]?.includes(sample.category)
  ) {
    throw new Error("Invalid status observation");
  }

  const timestamp = new Date(time).toISOString();

  if (previous && (
    previous.source !== sample.source ||
    previous.source_id !== sample.source_id ||
    previous.issue_key !== sample.issue_key
  )) {
    throw new Error("Incident identity mismatch");
  }

  const unchanged = () => ({
    incident: previous || null,
    events: [],
    ignored: true
  });

  if (
    previous &&
    time <= Date.parse(previous.last_observed_at)
  ) {
    return unchanged();
  }

  const active = previous?.status === "open";
  const condition = sample.condition;

  const events = [];

  function emit(incident, type, notificationType = null) {

    events.push({
      id: randomUUID(),
      incident_id: incident.id,
      event_type: type,
      severity: incident.current_severity,
      message: incident.message,
      metric_value: null,
      timestamp,
      notification_type: notificationType
    });
  }

  // Missing readings never resolve an incident.

  if (condition === "unknown") {

    if (!active) return unchanged();

    const incident = {
      ...previous,
      confirmed: false,
      last_observed_at: timestamp,
      recovery_samples: 0
    };

    if (previous.confirmed) {
      emit(incident, "unverified");
    }

    return { incident, events };
  }

  if (!active) {

    if (condition === "healthy") {
      return unchanged();
    }

    const incident = {
      id: randomUUID(),

      source: sample.source,
      source_id: sample.source_id,
      source_name: sample.source_name,
      issue_key: sample.issue_key,
      category: sample.category,

      status: "open",
      current_severity: condition,
      peak_severity: condition,

      message: sample.message,

      first_detected_at: timestamp,
      last_observed_at: timestamp,
      last_confirmed_at: timestamp,

      recovered_at: null,
      start_verified: sample.start_verified === true,
      confirmed: true,

      recovery_samples: 0,
      observation_count: 1,

      latest_value: null,
      peak_value: null,
      unit: null,

      metadata: sample.metadata || {}
    };

    emit(incident, "detected", condition);

    return { incident, events };
  }

  const incident = {
    ...previous,
    source_name: sample.source_name,
    message: sample.message,
    confirmed: true,

    last_observed_at: timestamp,
    last_confirmed_at: timestamp,

    observation_count:
      previous.observation_count + 1,

    metadata: {
      ...previous.metadata,
      ...sample.metadata
    }
  };

  if (!previous.confirmed) {
    emit(incident, "reconfirmed");
  }

  if (condition === "healthy") {

    incident.status = "recovered";
    incident.recovered_at = timestamp;

    emit(incident, "recovered", "recovery");

    return { incident, events };
  }

  if (condition !== previous.current_severity) {

    incident.current_severity = condition;

    if (condition === "critical") {

      incident.peak_severity = "critical";

      emit(incident, "escalated", "critical");

    } else {

      emit(incident, "deescalated");
    }
  }

  return { incident, events };
}

import { randomUUID } from "node:crypto";

export const RULES = Object.freeze({
  cpu: {
    label: "CPU",
    unit: "%",
    warning: 80,
    critical: 95,
    downgrade: 90,
    recovery: 75
  },
  ram: {
    label: "RAM",
    unit: "%",
    warning: 80,
    critical: 95,
    downgrade: 90,
    recovery: 75
  },
  disk: {
    label: "Storage",
    unit: "%",
    warning: 80,
    critical: 90,
    downgrade: 85,
    recovery: 78
  },
  temperature: {
    label: "Temperature",
    unit: "°C",
    warning: 70,
    critical: 80,
    downgrade: 77,
    recovery: 67
  }
});

const RECOVERY_SAMPLES = 3;
const DOWNGRADE_SAMPLES = 3;
const MAX_SAMPLE_GAP_MS = 90000;

export function evaluateMetricIncident(
  previous,
  sample
) {
  const rule = RULES[sample.metric];

  if (!rule) {
    throw new Error("Unsupported metric");
  }

  if (!sample.device_id || !sample.device_name) {
    throw new Error("Device identity required");
  }

  if (
    previous &&
    (
      previous.source !== "hardware" ||
      previous.source_id !== sample.device_id ||
      previous.issue_key !== sample.metric
    )
  ) {
    throw new Error("Incident identity mismatch");
  }

  const time = Date.parse(sample.timestamp);

  if (!Number.isFinite(time)) {
    throw new Error("Invalid sample timestamp");
  }

  const timestamp = new Date(time).toISOString();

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

  const value = sample.value;

  const valid =
    sample.valid === true &&
    Number.isFinite(value) &&
    (
      rule.unit !== "%" ||
      (value >= 0 && value <= 100)
    );

  const active = previous?.status === "open";

  const events = [];

  function emit(
    incident,
    eventType,
    notificationType = null
  ) {
    events.push({
      id: randomUUID(),
      incident_id: incident.id,
      event_type: eventType,
      severity: incident.current_severity,
      message: incident.message,
      metric_value: valid ? value : null,
      timestamp,
      notification_type: notificationType
    });
  }

  // Invalid or unavailable readings cannot
  // create or resolve a metric incident.

  if (!valid) {
    if (!active) return unchanged();

    const incident = {
      ...previous,

      confirmed: false,
      recovery_samples: 0,

      last_observed_at: timestamp,

      metadata: {
        ...previous.metadata,
        downgrade_samples: 0
      }
    };

    if (previous.confirmed) {
      emit(incident, "unverified");
    }

    return { incident, events };
  }

  const severity =
    value >= rule.critical
      ? "critical"
      : value >= rule.warning
        ? "warning"
        : null;

  const message =
    `${rule.label} at ${value}${rule.unit}`;

  // Open a new incident when a threshold
  // is exceeded.

  if (!active) {

    if (!severity) return unchanged();

    const incident = {
      id: randomUUID(),

      source: "hardware",
      source_id: sample.device_id,
      source_name: sample.device_name,
      issue_key: sample.metric,
      category: "hardware",

      status: "open",
      current_severity: severity,
      peak_severity: severity,

      message,

      first_detected_at: timestamp,
      last_observed_at: timestamp,
      last_confirmed_at: timestamp,
      recovered_at: null,

      start_verified: sample.start_verified === true,
      confirmed: true,

      recovery_samples: 0,
      observation_count: 1,

      latest_value: value,
      peak_value: value,
      unit: rule.unit,

      metadata: {
        downgrade_samples: 0
      }
    };

    emit(incident, "detected", severity);

    return { incident, events };
  }

  // Continue the existing incident.

  const incident = {
    ...previous,

    source_name: sample.device_name,

    confirmed: true,
    message,

    last_observed_at: timestamp,
    last_confirmed_at: timestamp,

    latest_value: value,

    peak_value: Math.max(
      previous.peak_value ?? value,
      value
    ),

    observation_count:
      previous.observation_count + 1,

    metadata: {
      ...previous.metadata
    }
  };

  // A missing collection interval breaks
  // consecutive recovery confirmation.

  const gap =
    time - Date.parse(previous.last_observed_at);

  if (
    gap > MAX_SAMPLE_GAP_MS ||
    !previous.confirmed
  ) {
    incident.recovery_samples = 0;
    incident.metadata.downgrade_samples = 0;
  }

  if (!previous.confirmed) {
    emit(incident, "reconfirmed");
  }

  // Recovery requires consecutive valid
  // readings below the recovery threshold.

  incident.recovery_samples =
    value < rule.recovery
      ? incident.recovery_samples + 1
      : 0;

  if (
    incident.recovery_samples >= RECOVERY_SAMPLES
  ) {
    incident.status = "recovered";
    incident.recovered_at = timestamp;

    incident.message =
      `${rule.label} recovered at ${value}${rule.unit}`;

    incident.metadata.downgrade_samples = 0;

    emit(incident, "recovered", "recovery");

    return { incident, events };
  }

  // Critical escalation is immediate.

  if (severity === "critical") {

    incident.metadata.downgrade_samples = 0;

    if (incident.current_severity !== "critical") {

      incident.current_severity = "critical";
      incident.peak_severity = "critical";

      emit(incident, "escalated", "critical");
    }

    return { incident, events };
  }

  // Critical downgrade requires three valid
  // readings below the downgrade threshold.

  if (incident.current_severity === "critical") {

    incident.metadata.downgrade_samples =
      value < rule.downgrade
        ? (incident.metadata.downgrade_samples || 0) + 1
        : 0;

    if (
      incident.metadata.downgrade_samples >=
      DOWNGRADE_SAMPLES
    ) {

      incident.current_severity = "warning";
      incident.metadata.downgrade_samples = 0;

      // Record the transition without another
      // audible warning notification.

      emit(incident, "deescalated");
    }
  }

  return { incident, events };
}

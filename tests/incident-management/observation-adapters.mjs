const METRICS = {
  cpu: "cpu_percent",
  ram: "ram_percent",
  disk: "disk_percent",
  temperature: "temperature_c"
};

export function deviceObservations(device, result) {

  const online = result.status === "online";

  const valid =
    online &&
    result.metrics_stale !== true;

  const timestamp = result.checked_at;

  const observations = [
    {
      kind: "status",
      source: "hardware",
      source_id: device.id,
      source_name: device.name,

      category: "connectivity",
      issue_key: "connection",

      condition:
        result.status === "unreachable"
          ? "critical"
          : result.status === "unstable"
            ? "warning"
            : online
              ? "healthy"
              : "unknown",

      message:
        online
          ? "Monitoring connection restored"
          : result.status === "unreachable"
            ? "Device unreachable"
            : "Monitoring connection unavailable",

      timestamp,

      metadata: {
        consecutive_failures:
          result.consecutive_failures ?? null,

        last_successful_at:
          result.last_successful_at ?? null
      }
    }
  ];

  for (const [metric, field] of Object.entries(METRICS)) {

    observations.push({
      kind: "metric",
      device_id: device.id,
      device_name: device.name,

      metric,
      value: result.metrics?.[field],

      valid:
        valid &&
        Number.isFinite(result.metrics?.[field]),

      timestamp
    });
  }

  for (const service of device.expectedServices || []) {

    const status = result.metrics?.services?.[service];

    const knownFailure = [
      "inactive",
      "failed",
      "activating",
      "deactivating",
      "reloading",
      "maintenance"
    ].includes(status);

    observations.push({

      kind: "status",
      source: "hardware",
      source_id: device.id,
      source_name: device.name,

      category: "service",
      issue_key: `service:${service}`,

      condition:
        !valid
          ? "unknown"
          : status === "active"
            ? "healthy"
            : knownFailure
              ? "critical"
              : "unknown",

      message:
        `${service} is ${valid ? status || "unknown" : "unverified"}`,

      timestamp,

      metadata: {
        service_name: service
      }
    });
  }

  return observations;
}

export function applicationObservation(
  app,
  timestamp,
  available = true
) {

  const condition =
    !available
      ? "unknown"
      : app.status === "down"
        ? "critical"
        : app.status === "up"
          ? "healthy"
          : "unknown";

  return {
    kind: "status",

    source: "application",
    source_id: String(app.id),
    source_name: app.name,

    category: "application",
    issue_key: "endpoint",

    condition,

    message:
      condition === "critical"
        ? "Application endpoint is not responding"
        : condition === "healthy"
          ? "Application endpoint recovered"
          : "Application endpoint condition unverified",

    timestamp,

    metadata: {
      monitor_status: app.status,
      response_ms: app.response_ms ?? null
    }
  };
}

export function integrationObservation(
  state,
  timestamp
) {

  const failures = state.failures || 0;

  return {
    kind: "status",

    source: "integration",
    source_id: "uptime-kuma",
    source_name: "Uptime Kuma",

    category: "integration",
    issue_key: "integration",

    condition:
      state.integrationAlert === true
        ? "warning"
        : failures === 0
          ? "healthy"
          : "unknown",

    message:
      state.integrationAlert === true
        ? "Application monitoring connection unavailable"
        : failures === 0
          ? "Application monitoring connection restored"
          : "Application monitoring connection unverified",

    timestamp,

    metadata: {
      consecutive_failures: failures
    }
  };
}

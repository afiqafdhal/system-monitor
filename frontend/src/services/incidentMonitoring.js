const METRICS = {
  cpu: "cpu_percent",
  ram: "ram_percent",
  disk: "disk_percent",
  temperature: "temperature_c"
};

export function classifyIssue(message = "", source = "hardware") {

  if (source === "application") {
    return { category: "Application", key: "endpoint" };
  }

  if (source === "integration") {
    return { category: "Integration", key: "integration" };
  }

  const text = message.trim();

  if (
    /^(Device unreachable|Monitoring connection unstable|connection recovered)/i.test(text)
  ) {
    return { category: "Connectivity", key: "connection" };
  }

  const metric = text.match(
    /^(cpu|ram|disk|temperature)(?: at | recovered)/i
  );

  if (metric) {
    return {
      category: "Hardware",
      key: metric[1].toLowerCase()
    };
  }

  const service =
    text.match(/^service:(.+) recovered$/i) ||
    text.match(/^(.+) is (active|inactive|failed|activating|deactivating|unknown|reloading|maintenance)$/i);

  if (service) {
    return {
      category: "Service",
      key: `service:${service[1]}`
    };
  }

  return {
    category: "Other",
    key: text
  };
}

export function buildActiveIncidents(
  devices,
  applicationData,
  hardwareAvailable,
  applicationsAvailable
) {

  const incidents = new Map();

  for (const device of devices || []) {

    for (const issue of device.issues || []) {

      const classification = classifyIssue(issue.message);

      let confirmed = hardwareAvailable;

      if (classification.category !== "Connectivity") {
        confirmed =
          confirmed &&
          device.status === "online" &&
          device.metrics_stale !== true;
      }

      const metric = METRICS[classification.key];

      if (metric) {
        confirmed =
          confirmed &&
          Number.isFinite(device.metrics?.[metric]);
      }

      if (classification.category === "Service") {

        const service =
          classification.key.slice("service:".length);

        const status =
          device.metrics?.services?.[service];

        confirmed =
          confirmed &&
          Boolean(status) &&
          status !== "unknown";
      }

      const id =
        `hardware:${device.id}:${classification.key}`;

      incidents.set(id, {
        id,
        name: device.name,
        message: issue.message,
        category: classification.category,
        severity: issue.type,
        confirmed,
        timestamp: device.checked_at,
        timestampLabel: "Device collection time",
        device_id: device.id,
        last_successful_at: device.last_successful_at
      });
    }
  }

  for (const app of applicationData?.applications || []) {

    if (app.status !== "down") continue;

    const id = `application:${app.id}:endpoint`;

    incidents.set(id, {
      id,
      name: app.name,
      message: "Application endpoint is not responding",
      category: "Application",
      severity: "critical",
      confirmed: applicationsAvailable,
      timestamp: applicationData.timestamp,
      timestampLabel: "Monitoring data retrieval"
    });
  }

  const rank = {
    critical: 0,
    warning: 1
  };

  return [...incidents.values()].sort((a, b) =>
    Number(b.confirmed) - Number(a.confirmed) ||
    (rank[a.severity] ?? 2) - (rank[b.severity] ?? 2) ||
    a.name.localeCompare(b.name)
  );
}

export function prepareNotificationHistory(notifications) {

  return (notifications || []).map(event => ({
    id: event.id,
    name: event.device_name,
    message: event.message,
    category: classifyIssue(
      event.message,
      event.source || "hardware"
    ).category,
    severity: event.type,
    timestamp: event.timestamp,
    timestampLabel: "Event recorded at",
    read: event.read,
    source: event.source
  })).sort((a, b) =>
    Date.parse(b.timestamp) - Date.parse(a.timestamp)
  );
}

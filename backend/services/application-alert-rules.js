export function evaluateApplicationAlerts(
  previous = {},
  applications = null
) {
  const state = {
    monitors: Object.fromEntries(
      Object.entries(previous.monitors || {})
        .map(([id, value]) => [id, { ...value }])
    ),
    failures: previous.failures || 0,
    integrationAlert: previous.integrationAlert || false
  };

  const alerts = [];

  function add(source, sourceId, name, type, message) {
    alerts.push({
      source,
      source_id: sourceId,
      device_name: name,
      type,
      message
    });
  }

  // Kuma connection unavailable.
  if (
    !Array.isArray(applications) ||
    applications.length === 0
  ) {
    state.failures++;

    if (
      state.failures >= 3 &&
      !state.integrationAlert
    ) {
      state.integrationAlert = true;

      add(
        "integration",
        "uptime-kuma",
        "Uptime Kuma",
        "warning",
        "Application monitoring connection unavailable"
      );
    }

    return { state, alerts };
  }

  // Kuma connection recovered.
  if (state.integrationAlert) {
    add(
      "integration",
      "uptime-kuma",
      "Uptime Kuma",
      "recovery",
      "Application monitoring connection restored"
    );
  }

  state.failures = 0;
  state.integrationAlert = false;

  for (const app of applications) {
    const id = String(app.id);

    if (!/^\d+$/.test(id)) continue;

    const old = state.monitors[id] || {};

    const next = {
      ...old,
      name: app.name,
      status: app.status
    };

    if (
      app.status === "down" &&
      !old.activeFailure
    ) {
      next.activeFailure = true;

      add(
        "application",
        id,
        app.name,
        "critical",
        "Application endpoint is not responding"
      );
    }

    if (app.status === "up") {
      if (old.activeFailure) {
        add(
          "application",
          id,
          app.name,
          "recovery",
          "Application endpoint recovered"
        );
      }

      next.activeFailure = false;
    }

    // Pending, unknown and maintenance do not
    // generate downtime or recovery alerts.
    state.monitors[id] = next;
  }

  return { state, alerts };
}

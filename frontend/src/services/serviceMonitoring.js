export function buildServiceMonitoring(devices, catalogue) {

  const byDevice = new Map();

  for (const service of catalogue.services || []) {
    const entries = byDevice.get(service.device_id) || [];
    entries.push(service);
    byDevice.set(service.device_id, entries);
  }

  const normalize = name =>
    name.endsWith(".service")
      ? name
      : `${name}.service`;

  const rows = devices.map(device => {

    const expected = byDevice.get(device.id) || [];

    const reported = device.metrics?.services || {};

    const available =
      device.status === "online" &&
      device.metrics_stale !== true &&
      Boolean(device.metrics);

    const normalized = new Map(
      Object.entries(reported).map(
        ([name, status]) => [normalize(name), status]
      )
    );

    const services = expected.map(service => ({
      ...service,

      status: available
        ? normalized.get(
            normalize(service.service_name)
          ) || "unknown"
        : "unavailable"
    }));

    const expectedNames = new Set(
      expected.map(
        s => normalize(s.service_name)
      )
    );

    const other = available
      ? Object.entries(reported)
          .filter(([name]) =>
            !expectedNames.has(normalize(name))
          )
          .map(([name, status]) => ({
            service_name: name,
            status
          }))
      : [];

    const total = services.length;

    const active = services.filter(
      s => s.status === "active"
    ).length;

    const unavailable = services.filter(
      s => s.status === "unavailable"
    ).length;

    const attention = total - active - unavailable;

    const condition =
      total === 0 ? "unconfigured" :
      !available ? "unavailable" :
      attention > 0 ? "attention" :
      "active";

    return {
      id: device.id,
      name: device.name,
      host: device.host,
      total,
      active,
      unavailable,
      attention,
      condition,
      services,
      other
    };
  });

  const rank = {
    attention: 0,
    unavailable: 1,
    unconfigured: 2,
    active: 3
  };

  rows.sort((a, b) =>
    rank[a.condition] - rank[b.condition] ||
    a.name.localeCompare(b.name)
  );

  return {
    rows,

    summary: {
      devices: rows.length,

      expected: rows.reduce(
        (n, r) => n + r.total, 0
      ),

      active: rows.reduce(
        (n, r) => n + r.active, 0
      ),

      attention: rows.reduce(
        (n, r) => n + r.attention, 0
      ),

      unavailable: rows.reduce(
        (n, r) => n + r.unavailable, 0
      )
    }
  };
}

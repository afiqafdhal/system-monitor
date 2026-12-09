import { pool } from "./database.js";

const RANGES = {
  "1h": 1,
  "6h": 6,
  "24h": 24,
  "7d": 168,
  "30d": 720,
  "90d": 2160,
  "1y": 8760
};

export async function getDeviceHistory(
  deviceId,
  range = "24h"
) {
  if (!Object.hasOwn(RANGES, range)) {
    throw new RangeError("Invalid history range");
  }

  const hours = RANGES[range];

  const device = await pool.query(`
    SELECT device_id, name, category
    FROM devices
    WHERE device_id = $1
  `, [deviceId]);

  if (!device.rowCount) {
    return null;
  }

  const resolution = hours <= 24
    ? "raw"
    : "hourly";

  const rawQuery = `
    SELECT
      checked_at AS timestamp,
      status,
      health,
      cpu_percent,
      ram_percent,
      disk_percent,
      temperature_c,
      uptime_seconds,
      collection_ms,
      metrics_stale
    FROM device_metrics
    WHERE device_id = $1
      AND checked_at >=
        NOW() - ($2::integer * INTERVAL '1 hour')
    ORDER BY checked_at ASC
  `;

  const hourlyQuery = `
    SELECT
      hour_start AS timestamp,
      sample_count,

      cpu_avg AS cpu_percent,
      cpu_min,
      cpu_max,

      ram_avg AS ram_percent,
      ram_min,
      ram_max,

      disk_avg AS disk_percent,
      disk_min,
      disk_max,

      temperature_avg AS temperature_c,
      temperature_min,
      temperature_max,

      online_count,
      unstable_count,
      unreachable_count,

      healthy_count,
      warning_count,
      critical_count,

      ROUND(
        100.0 * online_count /
        NULLIF(sample_count, 0),
        2
      )::double precision AS online_percent,

      collection_ms_avg AS collection_ms

    FROM device_metrics_hourly

    WHERE device_id = $1
      AND hour_start >= date_trunc(
        'hour',
        NOW() - ($2::integer * INTERVAL '1 hour'),
        'UTC'
      )

    ORDER BY hour_start ASC
  `;

  const result = await pool.query(
    resolution === "raw"
      ? rawQuery
      : hourlyQuery,
    [deviceId, hours]
  );

  return {
    device: device.rows[0],
    range,
    resolution,
    timezone: "UTC",
    points: result.rowCount,
    data: result.rows
  };
}

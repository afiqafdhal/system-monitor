import { pool } from "./database.js";

export async function aggregateHourlyMetrics({
  from = null,
  to = null,
  client = pool
} = {}) {
  const started = Date.now();

  const result = await client.query(`
    INSERT INTO device_metrics_hourly (
      device_id,
      hour_start,

      sample_count,

      online_count,
      unstable_count,
      unreachable_count,

      healthy_count,
      warning_count,
      critical_count,

      cpu_avg,
      cpu_min,
      cpu_max,

      ram_avg,
      ram_min,
      ram_max,

      disk_avg,
      disk_min,
      disk_max,

      temperature_avg,
      temperature_min,
      temperature_max,

      collection_ms_avg
    )

    SELECT
      device_id,
      date_trunc('hour', checked_at, 'UTC'),

      COUNT(*),

      COUNT(*) FILTER (
        WHERE status = 'online'
      ),

      COUNT(*) FILTER (
        WHERE status = 'unstable'
      ),

      COUNT(*) FILTER (
        WHERE status = 'unreachable'
      ),

      COUNT(*) FILTER (
        WHERE health = 'healthy'
      ),

      COUNT(*) FILTER (
        WHERE health = 'warning'
      ),

      COUNT(*) FILTER (
        WHERE health = 'critical'
      ),

      AVG(cpu_percent),
      MIN(cpu_percent),
      MAX(cpu_percent),

      AVG(ram_percent),
      MIN(ram_percent),
      MAX(ram_percent),

      AVG(disk_percent),
      MIN(disk_percent),
      MAX(disk_percent),

      AVG(temperature_c),
      MIN(temperature_c),
      MAX(temperature_c),

      AVG(collection_ms)

    FROM device_metrics

    WHERE checked_at >= COALESCE(
      $1::timestamptz,
      date_trunc('hour', NOW(), 'UTC')
        - INTERVAL '48 hours'
    )
    AND checked_at < COALESCE(
      $2::timestamptz,
      date_trunc('hour', NOW(), 'UTC')
        + INTERVAL '1 hour'
    )

    GROUP BY
      device_id,
      date_trunc('hour', checked_at, 'UTC')

    ON CONFLICT (device_id, hour_start)
    DO UPDATE SET

      sample_count = EXCLUDED.sample_count,

      online_count = EXCLUDED.online_count,
      unstable_count = EXCLUDED.unstable_count,
      unreachable_count = EXCLUDED.unreachable_count,

      healthy_count = EXCLUDED.healthy_count,
      warning_count = EXCLUDED.warning_count,
      critical_count = EXCLUDED.critical_count,

      cpu_avg = EXCLUDED.cpu_avg,
      cpu_min = EXCLUDED.cpu_min,
      cpu_max = EXCLUDED.cpu_max,

      ram_avg = EXCLUDED.ram_avg,
      ram_min = EXCLUDED.ram_min,
      ram_max = EXCLUDED.ram_max,

      disk_avg = EXCLUDED.disk_avg,
      disk_min = EXCLUDED.disk_min,
      disk_max = EXCLUDED.disk_max,

      temperature_avg = EXCLUDED.temperature_avg,
      temperature_min = EXCLUDED.temperature_min,
      temperature_max = EXCLUDED.temperature_max,

      collection_ms_avg = EXCLUDED.collection_ms_avg,

      updated_at = NOW()
  `, [from, to]);

  const output = {
    hourly_records: result.rowCount,
    duration_ms: Date.now() - started
  };

  console.log(
    `[HOURLY AGGREGATION] ` +
    `${output.hourly_records} records | ` +
    `${output.duration_ms}ms`
  );

  return output;
}

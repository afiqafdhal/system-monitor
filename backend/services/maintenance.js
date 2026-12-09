import { pool } from "./database.js";
import {
  aggregateHourlyMetrics
} from "./aggregation.js";

export async function previewRetention() {
  const result = await pool.query(`
    SELECT
      (
        SELECT COUNT(*)
        FROM device_metrics
        WHERE checked_at <
          date_trunc('hour', NOW(), 'UTC')
          - INTERVAL '90 days'
      ) AS expired_device_metrics,

      (
        SELECT COUNT(*)
        FROM service_metrics
        WHERE checked_at <
          date_trunc('hour', NOW(), 'UTC')
          - INTERVAL '90 days'
      ) AS expired_service_metrics,

      (
        SELECT COUNT(*)
        FROM device_metrics_hourly
        WHERE hour_start <
          date_trunc('hour', NOW(), 'UTC')
          - INTERVAL '365 days'
      ) AS expired_hourly_metrics,

      (
        SELECT COUNT(*)
        FROM notifications
        WHERE timestamp < NOW() - INTERVAL '365 days'
          AND read = TRUE
      ) AS expired_read_notifications,

      (
        SELECT COUNT(*)
        FROM device_events
        WHERE timestamp < NOW() - INTERVAL '365 days'
      ) AS expired_device_events,

      (
        SELECT COUNT(*)
        FROM collection_logs
        WHERE started_at < NOW() - INTERVAL '30 days'
      ) AS expired_collection_logs
  `);

  return result.rows[0];
}

export async function runMaintenance() {
  const started = Date.now();

  const client = await pool.connect();

  let locked = false;

  try {
    const lock = await client.query(`
      SELECT pg_try_advisory_lock(3902001) AS acquired
    `);

    locked = lock.rows[0].acquired;

    if (!locked) {
      console.log("[MAINTENANCE] Already running");
      return { skipped: true };
    }

    const aggregation = await aggregateHourlyMetrics();
    const retention = await previewRetention();

    const output = {
      aggregation,
      retention_preview: retention,
      deletion_enabled: false,
      duration_ms: Date.now() - started,
      timestamp: new Date().toISOString()
    };

    console.log(
      "[MAINTENANCE]",
      JSON.stringify(output)
    );

    return output;

  } finally {
    try {
      if (locked) {
        await client.query(`
          SELECT pg_advisory_unlock(3902001)
        `);
      }
    } finally {
      client.release();
    }
  }
}

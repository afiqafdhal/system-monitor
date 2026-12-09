import {
  persistDeviceIncidents
} from "./incidents/production-engine.mjs";

import { pool } from "./database.js";

async function transaction(callback) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("COMMIT");

    return result;

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;

  } finally {
    client.release();
  }
}

async function upsertDevice(client, device) {
  await client.query(`
    INSERT INTO devices (
      device_id,
      name,
      host,
      category,
      connection_type,
      enabled
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (device_id)
    DO UPDATE SET
      name = EXCLUDED.name,
      host = EXCLUDED.host,
      category = EXCLUDED.category,
      connection_type = EXCLUDED.connection_type,
      enabled = EXCLUDED.enabled,
      updated_at = NOW()
  `, [
    device.id,
    device.name,
    device.host,
    device.category ?? null,
    device.connection_type ?? "tailscale",
    device.enabled ?? true
  ]);
}

export async function syncDevices(devices) {
  return transaction(async client => {
    for (const device of devices) {
      await upsertDevice(client, device);
    }

    return devices.length;
  });
}

export async function saveDeviceMetrics(
  device,
  result,
  monitoringState = {},
  notifications = []
) {
  return transaction(async client => {
    await upsertDevice(client, device);

    const m = result.metrics || {};

    await client.query(`
      INSERT INTO device_metrics (
        device_id,
        checked_at,
        status,
        health,
        cpu_percent,
        ram_percent,
        ram_total_mb,
        ram_used_mb,
        disk_percent,
        disk_total_gb,
        disk_free_gb,
        temperature_c,
        uptime_seconds,
        collection_ms,
        consecutive_failures,
        metrics_stale,
        error_message,
        issues
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,
        $10,$11,$12,$13,$14,$15,$16,$17,$18
      )
      ON CONFLICT (device_id, checked_at)
      DO NOTHING
    `, [
      device.id,
      result.checked_at,
      result.status,
      result.health,
      m.cpu_percent ?? null,
      m.ram_percent ?? null,
      m.ram_total_mb ?? null,
      m.ram_used_mb ?? null,
      m.disk_percent ?? null,
      m.disk_total_gb ?? null,
      m.disk_free_gb ?? null,
      m.temperature_c ?? null,
      m.uptime_seconds ?? null,
      result.collection_ms ?? null,
      result.consecutive_failures ?? 0,
      result.metrics_stale ?? false,
      result.error ?? null,
      JSON.stringify(result.issues || [])
    ]);

    for (const [service, status] of
      Object.entries(m.services || {})) {

      await client.query(`
        INSERT INTO service_metrics (
          device_id,
          checked_at,
          service_name,
          status
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (
          device_id,
          checked_at,
          service_name
        )
        DO NOTHING
      `, [
        device.id,
        result.checked_at,
        service,
        status
      ]);
    }

    await persistDeviceIncidents(
      client,
      device,
      result,
      monitoringState
    );

    await client.query(`
      UPDATE devices
      SET monitoring_state = $2,
          updated_at = NOW()
      WHERE device_id = $1
    `, [
      device.id,
      JSON.stringify(monitoringState)
    ]);

    return true;
  });
}

async function writeNotifications(client, notifications) {
  if (!notifications.length) return;

  await client.query(`
    INSERT INTO notifications (
      id, device_id, device_name,
      type, message, read, timestamp
    )
    SELECT
      n.id, n.device_id, n.device_name,
      n.type, n.message,
      COALESCE(n.read, FALSE),
      n.timestamp
    FROM jsonb_to_recordset($1::jsonb) AS n(
      id UUID,
      device_id TEXT,
      device_name TEXT,
      type TEXT,
      message TEXT,
      read BOOLEAN,
      timestamp TIMESTAMPTZ
    )
    ON CONFLICT (id)
    DO UPDATE SET
      read = notifications.read OR EXCLUDED.read
    WHERE NOT notifications.read AND EXCLUDED.read
  `, [JSON.stringify(notifications)]);
}

export async function saveNotification(notification) {
  await writeNotifications(pool, [notification]);
}

export async function loadNotifications(limit = 500) {
  const result = await pool.query(`
    SELECT
      id,
      device_id,
      device_name,
      type,
      message,
      read,
      timestamp
    FROM notifications
    WHERE source = 'hardware'
    ORDER BY timestamp DESC
    LIMIT $1
  `, [limit]);

  return result.rows;
}

export async function markNotificationsRead(
  cutoff = new Date().toISOString(),
  liveNotifications = []
) {
  return transaction(async client => {
    await writeNotifications(
      client,
      liveNotifications.map(n => ({
        ...n,
        read: true
      }))
    );

    const result = await client.query(`
      UPDATE notifications
      SET read = TRUE
      WHERE read = FALSE
        AND timestamp <= $1
    `, [cutoff]);

    return result.rowCount;
  });
}

export async function loadMonitoringStates() {
  const result = await pool.query(`
    SELECT device_id, monitoring_state
    FROM devices
  `);

  return result.rows;
}

export async function saveCollectionLog(log) {
  await pool.query(`
    INSERT INTO collection_logs (
      started_at,
      completed_at,
      total_devices,
      online_devices,
      unstable_devices,
      unreachable_devices,
      duration_ms,
      status,
      error_message
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
  `, [
    log.started_at,
    log.completed_at,
    log.total_devices ?? 0,
    log.online_devices ?? 0,
    log.unstable_devices ?? 0,
    log.unreachable_devices ?? 0,
    log.duration_ms ?? null,
    log.status,
    log.error_message ?? null
  ]);
}

export async function getDatabaseCounts() {
  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM devices) AS devices,
      (SELECT COUNT(*) FROM device_metrics) AS device_metrics,
      (SELECT COUNT(*) FROM device_metrics_hourly) AS hourly_metrics,
      (SELECT COUNT(*) FROM service_metrics) AS service_metrics,
      (SELECT COUNT(*) FROM notifications) AS notifications,
      (SELECT COUNT(*) FROM notifications
        WHERE read = FALSE) AS unread_notifications,
      (SELECT COUNT(*) FROM device_events) AS device_events,
      (SELECT COUNT(*) FROM collection_logs) AS collection_logs
  `);

  return result.rows[0];
}


export async function loadUnifiedNotifications(limit = 500) {
  const result = await pool.query(`
    SELECT
      id,
      device_id,
      device_name,
      type,
      message,
      read,
      timestamp,
      source,
      COALESCE(source_id, device_id) AS source_id
    FROM notifications
    ORDER BY timestamp DESC, id DESC
    LIMIT $1
  `, [limit]);

  return result.rows;
}

export async function getUnifiedUnreadCount() {
  const result = await pool.query(`
    SELECT COUNT(*) AS total
    FROM notifications
    WHERE read = FALSE
  `);

  return Number(result.rows[0].total);
}

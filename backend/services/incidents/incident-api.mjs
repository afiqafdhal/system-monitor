import { pool } from "../database.js";
import { readFile } from "node:fs/promises";

export async function getIncidentSnapshot() {

  const configs = JSON.parse(
    await readFile(
      new URL(
        "../../../config/devices.json",
        import.meta.url
      ),
      "utf8"
    )
  ).filter(d => d.enabled);

  const enabled = new Set(
    configs.map(d => d.id)
  );

  const result = await pool.query(`
    SELECT *
    FROM incidents
    WHERE status = 'open'
    ORDER BY
      CASE current_severity
        WHEN 'critical' THEN 0
        ELSE 1
      END,
      source_name,
      issue_key
  `);

  const deviceRows = await pool.query(`
    SELECT
      device_id,
      monitoring_state
    FROM devices
    WHERE enabled = TRUE
  `);

  const appState = await pool.query(`
    SELECT state, updated_at
    FROM application_monitoring_state
    WHERE state_key = 'kuma'
  `);

  const now = Date.now();

  const freshDevices = new Set(
    deviceRows.rows.filter(row => {

      const time = Date.parse(
        row.monitoring_state?.latest_result?.checked_at
      );

      return enabled.has(row.device_id) &&
        Number.isFinite(time) &&
        now - time < 180000;

    }).map(row => row.device_id)
  );

  const app = appState.rows[0];

  const applicationFresh =
    Boolean(app) &&
    now - Date.parse(app.updated_at) < 90000;

  const applicationAvailable =
    applicationFresh &&
    app.state.failures === 0 &&
    !app.state.integrationAlert;

  const incidents = result.rows.map(row => {

    const hardware =
      row.source === "hardware";

    const fresh =

      now - Date.parse(row.last_observed_at) <
        (hardware ? 180000 : 90000)

      && (

        hardware
          ? freshDevices.has(row.source_id)

          : row.source === "application"
            ? applicationAvailable
            : applicationFresh
      );

    return {

      id: row.id,

      source: row.source,
      source_id: row.source_id,
      issue_key: row.issue_key,

      name: row.source_name,
      message: row.message,

      category:
        row.category.charAt(0).toUpperCase() +
        row.category.slice(1),

      severity: row.current_severity,

      confirmed: row.confirmed && fresh,

      timestamp: row.last_observed_at,
      timestampLabel: "Latest observation",

      first_detected_at: row.first_detected_at,
      last_observed_at: row.last_observed_at,
      last_confirmed_at: row.last_confirmed_at,

      start_verified: row.start_verified,

      peak_severity: row.peak_severity,
      latest_value: row.latest_value,
      peak_value: row.peak_value,

      recovery_samples: row.recovery_samples,
      unit: row.unit,

      last_successful_at:
        row.metadata?.last_successful_at,

      consecutive_failures:
        row.metadata?.consecutive_failures
    };
  });

  return {

    mode: "production-incidents",

    timestamp: new Date().toISOString(),

    incidents,

    coverage: {

      configured_devices: enabled.size,
      fresh_devices: freshDevices.size,

      application_state_fresh: applicationFresh,

      application_monitoring_available:
        applicationAvailable
    }
  };
}

import { pool } from "./database.js";

import {
  aggregateHourlyMetrics
} from "./aggregation.js";

export async function runRetention({
  dryRun = true
} = {}) {

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(`
      SET LOCAL statement_timeout = '60s'
    `);

    await client.query(`
      SET LOCAL lock_timeout = '5s'
    `);

    const lock = await client.query(`
      SELECT
        pg_try_advisory_xact_lock(3902001)
        AS acquired
    `);

    if (!lock.rows[0].acquired) {
      await client.query("ROLLBACK");

      return {
        skipped: true,
        reason: "Maintenance already running"
      };
    }

    const cutoffs = await client.query(`
      SELECT
        date_trunc('hour', NOW(), 'UTC')
          - INTERVAL '90 days' AS raw_cutoff,

        date_trunc('hour', NOW(), 'UTC')
          - INTERVAL '365 days' AS hourly_cutoff,

        NOW() - INTERVAL '365 days'
          AS notification_cutoff,

        NOW() - INTERVAL '30 days'
          AS log_cutoff
    `);

    const limits = cutoffs.rows[0];

    const expired = await client.query(`
      SELECT
        date_trunc(
          'hour', MIN(checked_at), 'UTC'
        ) AS oldest_hour

      FROM device_metrics

      WHERE checked_at < $1
    `, [limits.raw_cutoff]);

    const oldest = expired.rows[0].oldest_hour;

    const output = {
      dry_run: dryRun,
      raw_metrics: 0,
      service_metrics: 0,
      hourly_metrics: 0,
      read_notifications: 0,
      device_events: 0,
      collection_logs: 0
    };

    if (oldest) {

      // Prevent concurrent metric changes during
      // historical aggregation and deletion.
      await client.query(`
        LOCK TABLE device_metrics
        IN SHARE ROW EXCLUSIVE MODE
      `);

      await client.query(`
        LOCK TABLE service_metrics
        IN SHARE ROW EXCLUSIVE MODE
      `);

      const from = new Date(oldest);

      const to = new Date(Math.min(
        from.getTime() + 24 * 3600000,
        new Date(limits.raw_cutoff).getTime()
      ));

      await aggregateHourlyMetrics({
        from: from.toISOString(),
        to: to.toISOString(),
        client
      });

      const coverage = await client.query(`
        WITH raw_hours AS (
          SELECT
            device_id,
            date_trunc(
              'hour', checked_at, 'UTC'
            ) AS hour_start,
            COUNT(*) AS raw_count

          FROM device_metrics

          WHERE checked_at >= $1
            AND checked_at < $2

          GROUP BY
            device_id,
            date_trunc(
              'hour', checked_at, 'UTC'
            )
        )

        SELECT COUNT(*) AS invalid

        FROM raw_hours r

        LEFT JOIN device_metrics_hourly h
          ON h.device_id = r.device_id
          AND h.hour_start = r.hour_start

        WHERE h.sample_count IS NULL
           OR h.sample_count <> r.raw_count
      `, [from, to]);

      if (Number(coverage.rows[0].invalid) > 0) {
        throw new Error(
          "Aggregation coverage incomplete"
        );
      }

      const services = await client.query(`
        SELECT COUNT(*) AS total

        FROM service_metrics

        WHERE checked_at >= $1
          AND checked_at < $2
      `, [from, to]);

      output.service_metrics =
        Number(services.rows[0].total);

      if (dryRun) {

        const raw = await client.query(`
          SELECT COUNT(*) AS total

          FROM device_metrics

          WHERE checked_at >= $1
            AND checked_at < $2
        `, [from, to]);

        output.raw_metrics =
          Number(raw.rows[0].total);

      } else {

        const deleted = await client.query(`
          DELETE FROM device_metrics

          WHERE checked_at >= $1
            AND checked_at < $2
        `, [from, to]);

        output.raw_metrics = deleted.rowCount;
      }

      output.batch = {
        from: from.toISOString(),
        to: to.toISOString()
      };
    }

    const policies = [
      {
        key: "hourly_metrics",
        table: "device_metrics_hourly",
        condition: "hour_start < $1",
        cutoff: limits.hourly_cutoff
      },
      {
        key: "read_notifications",
        table: "notifications",
        condition: "timestamp < $1 AND read = TRUE",
        cutoff: limits.notification_cutoff
      },
      {
        key: "device_events",
        table: "device_events",
        condition: "timestamp < $1",
        cutoff: limits.notification_cutoff
      },
      {
        key: "collection_logs",
        table: "collection_logs",
        condition: "started_at < $1",
        cutoff: limits.log_cutoff
      }
    ];

    for (const policy of policies) {

      if (dryRun) {

        const result = await client.query(`
          SELECT COUNT(*) AS total
          FROM ${policy.table}
          WHERE ${policy.condition}
        `, [policy.cutoff]);

        output[policy.key] =
          Number(result.rows[0].total);

      } else {

        const result = await client.query(`
          DELETE FROM ${policy.table}
          WHERE ${policy.condition}
        `, [policy.cutoff]);

        output[policy.key] = result.rowCount;
      }
    }

    await client.query(
      dryRun ? "ROLLBACK" : "COMMIT"
    );

    console.log(
      "[RETENTION]",
      JSON.stringify(output)
    );

    return output;

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;

  } finally {
    client.release();
  }
}

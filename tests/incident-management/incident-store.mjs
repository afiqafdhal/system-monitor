const INCIDENT_FIELDS = [
  "id",
  "source",
  "source_id",
  "source_name",
  "issue_key",
  "category",
  "status",
  "current_severity",
  "peak_severity",
  "message",
  "first_detected_at",
  "last_observed_at",
  "last_confirmed_at",
  "recovered_at",
  "start_verified",
  "confirmed",
  "recovery_samples",
  "observation_count",
  "latest_value",
  "peak_value",
  "unit",
  "metadata"
];

export async function loadLatestIncident(
  client,
  source,
  sourceId,
  issueKey
) {
  const result = await client.query(`
    SELECT *
    FROM incidents
    WHERE source = $1
      AND source_id = $2
      AND issue_key = $3
    ORDER BY first_detected_at DESC, id DESC
    LIMIT 1
  `, [source, sourceId, issueKey]);

  return result.rows[0] || null;
}

export async function saveIncident(
  client,
  incident,
  events = []
) {
  if (!incident) return;

  const values = INCIDENT_FIELDS.map(field =>
    field === "metadata"
      ? JSON.stringify(incident[field] || {})
      : incident[field] ?? null
  );

  const placeholders = INCIDENT_FIELDS.map(
    (_, index) => `$${index + 1}`
  ).join(", ");

  const updates = INCIDENT_FIELDS
    .filter(field => ![
      "id",
      "source",
      "source_id",
      "issue_key",
      "first_detected_at",
      "start_verified"
    ].includes(field))
    .map(field =>
      `${field} = EXCLUDED.${field}`
    ).join(", ");

  const saved = await client.query(`
    INSERT INTO incidents (
      ${INCIDENT_FIELDS.join(", ")}
    )
    VALUES (${placeholders})
    ON CONFLICT (id)
    DO UPDATE SET
      ${updates},
      updated_at = NOW()
    WHERE incidents.last_observed_at <
          EXCLUDED.last_observed_at
  `, values);

  if (saved.rowCount === 0) {
    return { saved: false, events: 0 };
  }

  for (const event of events) {

    if (event.incident_id !== incident.id) {
      throw new Error("Incident event identity mismatch");
    }

    await client.query(`
      INSERT INTO incident_events (
        id,
        incident_id,
        event_type,
        severity,
        message,
        metric_value,
        details,
        timestamp
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      ON CONFLICT (id) DO NOTHING
    `, [
      event.id,
      incident.id,
      event.event_type,
      event.severity,
      event.message,
      event.metric_value ?? null,
      JSON.stringify({
        notification_type:
          event.notification_type ?? null
      }),
      event.timestamp
    ]);
  }

  return {
    saved: true,
    events: events.length
  };
}

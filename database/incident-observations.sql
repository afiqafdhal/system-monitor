BEGIN;

CREATE TABLE IF NOT EXISTS incident_observation_state (
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    issue_key TEXT NOT NULL,

    last_observed_at TIMESTAMPTZ NOT NULL,

    healthy BOOLEAN NOT NULL DEFAULT FALSE,

    PRIMARY KEY (source, source_id, issue_key)
);

COMMIT;

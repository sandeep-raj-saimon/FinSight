BEGIN;

CREATE SCHEMA web_sessions;

CREATE TABLE web_sessions.sessions (
    id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{32}$'),
    payload bytea NOT NULL,
    expires_at timestamptz NOT NULL
);

CREATE INDEX sessions_expiry_idx ON web_sessions.sessions (expires_at);

COMMIT;

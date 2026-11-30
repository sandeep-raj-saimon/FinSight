BEGIN;

REVOKE ALL PRIVILEGES ON SCHEMA web_sessions
    FROM PUBLIC, finsight_web_runtime, finsight_identity_owner, finsight_identity_runtime;
REVOKE ALL PRIVILEGES ON TABLE web_sessions.sessions
    FROM PUBLIC, finsight_web_runtime, finsight_identity_owner, finsight_identity_runtime;

-- The original local setup granted this login access before dedicated runtime roles.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'finsight_web_local') THEN
        REVOKE ALL PRIVILEGES ON SCHEMA web_sessions FROM finsight_web_local;
        REVOKE ALL PRIVILEGES ON TABLE web_sessions.sessions FROM finsight_web_local;
    END IF;
END
$$;

GRANT USAGE ON SCHEMA web_sessions TO finsight_web_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE web_sessions.sessions TO finsight_web_runtime;

COMMIT;

-- Run with psql as the provisioner, connected to the FinSight database.
BEGIN;

DO $$
DECLARE
    role_name text;
    runtime_login boolean;
    existing pg_roles%ROWTYPE;
BEGIN
    FOR role_name, runtime_login IN VALUES
        ('finsight_identity_owner', false),
        ('finsight_identity_runtime', true),
        ('finsight_web_owner', false),
        ('finsight_web_runtime', true)
    LOOP
        SELECT * INTO existing FROM pg_roles WHERE rolname = role_name;
        IF NOT FOUND THEN
            EXECUTE format('CREATE ROLE %I %s', role_name,
                           CASE WHEN runtime_login THEN 'LOGIN' ELSE 'NOLOGIN' END);
        ELSIF existing.rolcanlogin <> runtime_login OR existing.rolsuper OR existing.rolcreatedb
              OR existing.rolcreaterole OR existing.rolreplication OR existing.rolbypassrls
              OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = existing.oid)
              OR EXISTS (SELECT 1 FROM pg_database WHERE datname = current_database()
                         AND datdba = existing.oid) THEN
            RAISE EXCEPTION 'Existing role % is incompatible with the FinSight isolation policy', role_name;
        END IF;
    END LOOP;
END
$$;

GRANT CONNECT, CREATE ON DATABASE :"DBNAME" TO finsight_identity_owner, finsight_web_owner;
GRANT CONNECT ON DATABASE :"DBNAME" TO finsight_identity_runtime, finsight_web_runtime;

-- Adopt only the M0 objects in databases that already applied the initial migrations.
DO $$
BEGIN
    IF to_regnamespace('identity') IS NOT NULL THEN
        ALTER SCHEMA identity OWNER TO finsight_identity_owner;
        ALTER TABLE IF EXISTS identity.users OWNER TO finsight_identity_owner;
        ALTER TABLE IF EXISTS identity.tenants OWNER TO finsight_identity_owner;
        ALTER TABLE IF EXISTS identity.memberships OWNER TO finsight_identity_owner;
    END IF;
    IF to_regnamespace('web_sessions') IS NOT NULL THEN
        ALTER SCHEMA web_sessions OWNER TO finsight_web_owner;
        ALTER TABLE IF EXISTS web_sessions.sessions OWNER TO finsight_web_owner;
    END IF;
END
$$;

COMMIT;

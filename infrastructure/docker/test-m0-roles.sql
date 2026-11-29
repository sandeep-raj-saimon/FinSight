-- Run as the provisioner on a disposable database with both schemas migrated.
BEGIN;

SET LOCAL ROLE finsight_identity_runtime;
INSERT INTO identity.users (id, issuer, subject)
VALUES ('5c69c661-babd-49be-8d59-e8ff79911dcc', 'https://role-test.invalid/', 'synthetic-subject');
INSERT INTO identity.tenants (id, owner_user_id)
VALUES ('e29a2552-7cb8-4d48-9c01-3b6d027131d6', '5c69c661-babd-49be-8d59-e8ff79911dcc');
INSERT INTO identity.memberships (tenant_id, user_id)
VALUES ('e29a2552-7cb8-4d48-9c01-3b6d027131d6', '5c69c661-babd-49be-8d59-e8ff79911dcc');

DO $$
DECLARE
    operation text;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM identity.users u
        JOIN identity.tenants t ON t.owner_user_id = u.id
        JOIN identity.memberships m ON m.tenant_id = t.id AND m.user_id = u.id
        WHERE u.id = '5c69c661-babd-49be-8d59-e8ff79911dcc' AND m.status = 'active'
    ) THEN
        RAISE EXCEPTION 'Identity runtime could not read its provisioned workspace';
    END IF;

    FOR operation IN VALUES
        ('SELECT id FROM web_sessions.sessions'),
        ('INSERT INTO web_sessions.sessions (id, payload, expires_at) VALUES (repeat(''a'', 32), decode(''01'', ''hex''), now())'),
        ('UPDATE web_sessions.sessions SET expires_at = now()'),
        ('DELETE FROM web_sessions.sessions'),
        ('UPDATE identity.memberships SET status = ''revoked'''),
        ('DELETE FROM identity.memberships')
    LOOP
        BEGIN
            EXECUTE operation;
            RAISE EXCEPTION 'Identity runtime unexpectedly permitted: %', operation;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END;
    END LOOP;
END
$$;

RESET ROLE;
SET LOCAL ROLE finsight_web_runtime;
INSERT INTO web_sessions.sessions (id, payload, expires_at)
VALUES (repeat('b', 32), decode('01', 'hex'), now());
UPDATE web_sessions.sessions SET payload = decode('02', 'hex') WHERE id = repeat('b', 32);

DO $$
DECLARE
    operation text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM web_sessions.sessions WHERE id = repeat('b', 32) AND payload = decode('02', 'hex')) THEN
        RAISE EXCEPTION 'Web runtime could not read its updated session';
    END IF;

    FOR operation IN VALUES
        ('SELECT id FROM identity.users'),
        ('INSERT INTO identity.users (issuer, subject) VALUES (''https://role-test.invalid/'', ''unauthorized-subject'')'),
        ('UPDATE identity.users SET status = ''disabled'''),
        ('DELETE FROM identity.users')
    LOOP
        BEGIN
            EXECUTE operation;
            RAISE EXCEPTION 'Web runtime unexpectedly permitted: %', operation;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END;
    END LOOP;
END
$$;

DELETE FROM web_sessions.sessions WHERE id = repeat('b', 32);

RESET ROLE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'finsight_web_local') THEN
        IF has_schema_privilege('finsight_web_local', 'web_sessions', 'USAGE,CREATE')
            OR has_table_privilege('finsight_web_local', 'web_sessions.sessions', 'SELECT,INSERT,UPDATE,DELETE') THEN
            RAISE EXCEPTION 'Legacy web login retains privileges on web sessions';
        END IF;

        SET LOCAL ROLE finsight_web_local;
        BEGIN
            PERFORM id FROM web_sessions.sessions;
            RAISE EXCEPTION 'Legacy web login could read web sessions';
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END;
        RESET ROLE;
    END IF;
END
$$;

ROLLBACK;

BEGIN;

-- Keep the failure assertion local to this test session.
CREATE FUNCTION pg_temp.expect_constraint(statement text, expected_state text, expected_name text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    actual_state text;
    actual_name text;
BEGIN
    EXECUTE statement;
    RAISE EXCEPTION 'Expected constraint %', expected_name;
EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_name = CONSTRAINT_NAME;
    IF actual_state <> expected_state OR actual_name <> expected_name THEN
        RAISE;
    END IF;
END;
$$;

DO $$
DECLARE
    issuer_url constant text := 'https://identity.example.test/';
    alice uuid;
    bob uuid;
    alice_tenant uuid;
    bob_tenant uuid;
BEGIN
    INSERT INTO identity.users (issuer, subject) VALUES (issuer_url, 'example|Alice') RETURNING id INTO alice;
    INSERT INTO identity.users (issuer, subject) VALUES (issuer_url, 'example|alice') RETURNING id INTO bob;
    INSERT INTO identity.users (issuer, subject) VALUES ('https://other.example.test/', 'example|Alice');

    INSERT INTO identity.tenants (owner_user_id) VALUES (alice) RETURNING id INTO alice_tenant;
    INSERT INTO identity.tenants (owner_user_id) VALUES (bob) RETURNING id INTO bob_tenant;
    INSERT INTO identity.memberships (tenant_id, user_id) VALUES (alice_tenant, alice), (bob_tenant, bob);

    IF (
        SELECT count(*)
        FROM identity.users AS u
        JOIN identity.tenants AS t ON t.owner_user_id = u.id
        JOIN identity.memberships AS m ON (m.tenant_id, m.user_id) = (t.id, u.id)
        WHERE u.issuer = issuer_url AND u.subject = 'example|Alice'
            AND t.id = alice_tenant AND t.kind = 'personal' AND m.role = 'owner'
            AND u.status = 'active' AND t.status = 'active' AND m.status = 'active'
    ) <> 1 THEN
        RAISE EXCEPTION 'Active owner must resolve to exactly one personal workspace';
    END IF;

    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.users (issuer, subject) VALUES (%L, %L)', issuer_url, 'example|Alice'),
        '23505', 'users_issuer_subject_key'
    );
    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.users (issuer, subject) VALUES (%L, %L)', issuer_url, ''),
        '23514', 'users_subject_nonblank'
    );
    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.tenants (owner_user_id) VALUES (%L)', alice),
        '23505', 'tenants_owner_key'
    );
    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.tenants (owner_user_id) VALUES (%L)', '00000000-0000-4000-8000-000000000001'),
        '23503', 'tenants_owner_user_id_fkey'
    );
    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.memberships (tenant_id, user_id) VALUES (%L, %L)', alice_tenant, alice),
        '23505', 'memberships_pkey'
    );
    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.memberships (tenant_id, user_id) VALUES (%L, %L)', alice_tenant, bob),
        '23503', 'memberships_tenant_owner_fk'
    );
    PERFORM pg_temp.expect_constraint(
        format('UPDATE identity.memberships SET role = %L WHERE tenant_id = %L', 'admin', alice_tenant),
        '23514', 'memberships_role_check'
    );
    PERFORM pg_temp.expect_constraint(
        format('UPDATE identity.users SET status = %L WHERE id = %L', 'unknown', alice),
        '23514', 'users_status_check'
    );
    PERFORM pg_temp.expect_constraint(
        format('UPDATE identity.tenants SET kind = %L WHERE id = %L', 'shared', alice_tenant),
        '23514', 'tenants_kind_check'
    );
    PERFORM pg_temp.expect_constraint(
        format('UPDATE identity.tenants SET status = %L WHERE id = %L', 'unknown', alice_tenant),
        '23514', 'tenants_status_check'
    );
    PERFORM pg_temp.expect_constraint(
        format('UPDATE identity.memberships SET status = %L WHERE tenant_id = %L', 'unknown', alice_tenant),
        '23514', 'memberships_status_check'
    );

    UPDATE identity.users SET status = 'disabled' WHERE id = alice;
    UPDATE identity.tenants SET status = 'archived' WHERE id = alice_tenant;
    UPDATE identity.memberships SET status = 'revoked' WHERE (tenant_id, user_id) = (alice_tenant, alice);

    IF NOT EXISTS (
        SELECT 1
        FROM identity.users AS u
        JOIN identity.tenants AS t ON t.owner_user_id = u.id
        JOIN identity.memberships AS m ON (m.tenant_id, m.user_id) = (t.id, u.id)
        WHERE u.id = alice AND t.id = alice_tenant
            AND u.status = 'disabled' AND t.status = 'archived' AND m.status = 'revoked'
    ) THEN
        RAISE EXCEPTION 'Lifecycle changes must preserve the user, workspace and membership';
    END IF;

    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.tenants (owner_user_id) VALUES (%L)', alice),
        '23505', 'tenants_owner_key'
    );
    PERFORM pg_temp.expect_constraint(
        format('INSERT INTO identity.memberships (tenant_id, user_id) VALUES (%L, %L)', alice_tenant, alice),
        '23505', 'memberships_pkey'
    );
END;
$$;

ROLLBACK;

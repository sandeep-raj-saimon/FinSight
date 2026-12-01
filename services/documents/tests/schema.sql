BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_namespace n
        JOIN pg_roles r ON r.oid = n.nspowner
        WHERE n.nspname = 'documents' AND r.rolname = 'finsight_documents_owner' AND NOT r.rolcanlogin
    ) THEN
        RAISE EXCEPTION 'The Documents schema must belong to the non-login Documents owner';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_roles
        WHERE rolname IN ('finsight_identity_runtime', 'finsight_web_runtime')
          AND has_schema_privilege(oid, 'documents', 'USAGE')
    ) THEN
        RAISE EXCEPTION 'M0 runtime roles must have no access to Documents';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_namespace
        WHERE nspname IN ('identity', 'web_sessions')
          AND has_schema_privilege('finsight_documents_owner', oid, 'USAGE')
    ) THEN
        RAISE EXCEPTION 'The Documents owner must have no access to M0 schemas';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_namespace n
        CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
        WHERE n.nspname = 'documents' AND a.grantee = 0
    ) THEN
        RAISE EXCEPTION 'The Documents schema must have no public grants';
    END IF;
END
$$;

SET LOCAL ROLE finsight_documents_owner;

CREATE FUNCTION pg_temp.expect_sqlstate(statement text, expected_state text)
RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE statement;
    RAISE EXCEPTION 'Expected % for %', expected_state, statement;
EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> expected_state THEN
        RAISE;
    END IF;
END
$$;

DO $$
DECLARE
    tenant_a constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    tenant_b constant uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    document_id constant uuid := '11111111-1111-4111-8111-111111111111';
    failed_id uuid;
    abandoned_id uuid;
    checksum constant bytea := decode(repeat('a1', 32), 'hex');
BEGIN
    INSERT INTO documents.documents (tenant_id, id) VALUES (tenant_a, document_id);

    PERFORM pg_temp.expect_sqlstate(format(
        'INSERT INTO documents.document_versions
             (tenant_id, document_id, version_number, source, content_type, size_bytes, checksum_sha256)
         VALUES (%L, %L, 1, %L, %L, 42, %L)',
        tenant_b, document_id, 'manual_upload', 'application/pdf', checksum
    ), '23503');

    PERFORM pg_temp.expect_sqlstate(format(
        'INSERT INTO documents.documents (tenant_id, id) VALUES (%L, %L)', tenant_a, document_id
    ), '23505');

    INSERT INTO documents.documents (tenant_id, id, retain_until)
    VALUES (tenant_b, document_id, now() + interval '1 day');

    INSERT INTO documents.document_versions
        (tenant_id, document_id, version_number, source, content_type, size_bytes, checksum_sha256)
    VALUES
        (tenant_a, document_id, 1, 'manual_upload', 'application/pdf', 42, checksum),
        (tenant_a, document_id, 2, 'manual_upload', 'application/pdf', 42, checksum),
        (tenant_b, document_id, 1, 'manual_upload', 'application/pdf', 42, checksum);

    PERFORM pg_temp.expect_sqlstate(format(
        'INSERT INTO documents.document_versions
         SELECT * FROM documents.document_versions
         WHERE tenant_id = %L AND document_id = %L AND version_number = 1', tenant_a, document_id
    ), '23505');

    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.document_versions SET version_number = 0 WHERE tenant_id = %L', tenant_a
    ), '23514');
    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.document_versions SET source = %L WHERE tenant_id = %L', 'unknown', tenant_a
    ), '23514');
    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.document_versions SET content_type = %L WHERE tenant_id = %L', ' ', tenant_a
    ), '23514');
    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.document_versions SET size_bytes = 0 WHERE tenant_id = %L', tenant_a
    ), '23514');
    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.document_versions SET checksum_sha256 = decode(%L, %L) WHERE tenant_id = %L',
        'a1', 'hex', tenant_a
    ), '23514');

    PERFORM pg_temp.expect_sqlstate(format(
        'INSERT INTO documents.documents (tenant_id, status) VALUES (%L, %L)', tenant_a, 'available'
    ), '23514');

    UPDATE documents.documents SET status = 'available'
    WHERE tenant_id = tenant_a AND id = document_id;

    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.documents SET status = %L WHERE tenant_id = %L AND id = %L',
        'deleting', tenant_a, document_id
    ), '23514');

    UPDATE documents.documents SET status = 'deleting', deletion_requested_at = now()
    WHERE tenant_id = tenant_a AND id = document_id;

    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.documents SET status = %L WHERE tenant_id = %L AND id = %L',
        'available', tenant_a, document_id
    ), '23514');

    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.documents SET status = %L, deleted_at = now() - interval %L
         WHERE tenant_id = %L AND id = %L', 'deleted', '1 second', tenant_a, document_id
    ), '23514');

    UPDATE documents.documents SET status = 'deleted', deleted_at = now()
    WHERE tenant_id = tenant_a AND id = document_id;

    -- A repeated completion can retain the original timestamps without reopening access.
    UPDATE documents.documents SET status = 'deleted'
    WHERE tenant_id = tenant_a AND id = document_id;

    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.documents SET deleted_at = now() + interval %L
         WHERE tenant_id = %L AND id = %L', '1 second', tenant_a, document_id
    ), '23514');

    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.documents
         SET status = %L, deletion_requested_at = NULL, deleted_at = NULL
         WHERE tenant_id = %L AND id = %L', 'pending', tenant_a, document_id
    ), '23514');

    IF (SELECT status FROM documents.documents WHERE tenant_id = tenant_b AND id = document_id)
        IS DISTINCT FROM 'pending' THEN
        RAISE EXCEPTION 'The same document ID in the other tenant changed';
    END IF;

    INSERT INTO documents.documents (tenant_id) VALUES (tenant_a) RETURNING id INTO failed_id;
    UPDATE documents.documents SET status = 'failed' WHERE tenant_id = tenant_a AND id = failed_id;
    PERFORM pg_temp.expect_sqlstate(format(
        'UPDATE documents.documents SET status = %L WHERE tenant_id = %L AND id = %L',
        'available', tenant_a, failed_id
    ), '23514');
    UPDATE documents.documents SET status = 'deleting', deletion_requested_at = now()
    WHERE tenant_id = tenant_a AND id = failed_id;

    INSERT INTO documents.documents (tenant_id) VALUES (tenant_a) RETURNING id INTO abandoned_id;
    UPDATE documents.documents SET status = 'deleting', deletion_requested_at = now()
    WHERE tenant_id = tenant_a AND id = abandoned_id;
END
$$;

ROLLBACK;

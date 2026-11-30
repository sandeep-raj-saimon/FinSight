BEGIN;

CREATE SCHEMA documents;
REVOKE ALL PRIVILEGES ON SCHEMA documents FROM PUBLIC;

CREATE TABLE documents.documents (
    tenant_id uuid NOT NULL,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(),
    retain_until timestamptz,
    deletion_requested_at timestamptz,
    deleted_at timestamptz,
    CONSTRAINT documents_pkey PRIMARY KEY (tenant_id, id),
    CONSTRAINT documents_status_check
        CHECK (status IN ('pending', 'available', 'failed', 'deleting', 'deleted')),
    CONSTRAINT documents_deletion_timestamps_check CHECK (
        CASE status
            WHEN 'deleting' THEN deletion_requested_at IS NOT NULL AND deleted_at IS NULL
            WHEN 'deleted' THEN deletion_requested_at IS NOT NULL AND deleted_at IS NOT NULL
                AND deleted_at >= deletion_requested_at
            ELSE deletion_requested_at IS NULL AND deleted_at IS NULL
        END
    )
);

CREATE TABLE documents.document_versions (
    tenant_id uuid NOT NULL,
    document_id uuid NOT NULL,
    version_number integer NOT NULL,
    source text NOT NULL,
    content_type text NOT NULL,
    size_bytes bigint NOT NULL,
    checksum_sha256 bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT document_versions_pkey PRIMARY KEY (tenant_id, document_id, version_number),
    CONSTRAINT document_versions_document_fk FOREIGN KEY (tenant_id, document_id)
        REFERENCES documents.documents (tenant_id, id),
    CONSTRAINT document_versions_number_check CHECK (version_number > 0),
    CONSTRAINT document_versions_source_check CHECK (source = 'manual_upload'),
    CONSTRAINT document_versions_content_type_nonblank CHECK (content_type ~ '[^[:space:]]'),
    CONSTRAINT document_versions_size_check CHECK (size_bytes > 0),
    CONSTRAINT document_versions_checksum_check CHECK (octet_length(checksum_sha256) = 32)
);

REVOKE ALL PRIVILEGES ON TABLE documents.documents, documents.document_versions FROM PUBLIC;

CREATE FUNCTION documents.enforce_document_lifecycle() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'pending' THEN
            RAISE check_violation USING MESSAGE = 'A new document must be pending';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
        (OLD.status = 'pending' AND NEW.status IN ('available', 'failed', 'deleting'))
        OR (OLD.status IN ('available', 'failed') AND NEW.status = 'deleting')
        OR (OLD.status = 'deleting' AND NEW.status = 'deleted')
    ) THEN
        RAISE check_violation USING MESSAGE = 'Invalid document status transition';
    END IF;

    IF (OLD.deletion_requested_at IS NOT NULL
            AND NEW.deletion_requested_at IS DISTINCT FROM OLD.deletion_requested_at)
        OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at) THEN
        RAISE check_violation USING MESSAGE = 'Document deletion timestamps cannot be changed once set';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL PRIVILEGES ON FUNCTION documents.enforce_document_lifecycle() FROM PUBLIC;

CREATE TRIGGER documents_enforce_lifecycle
    BEFORE INSERT OR UPDATE OF status, deletion_requested_at, deleted_at ON documents.documents
    FOR EACH ROW EXECUTE FUNCTION documents.enforce_document_lifecycle();

COMMIT;

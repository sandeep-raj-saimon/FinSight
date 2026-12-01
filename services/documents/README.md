# Documents

The Documents module owns metadata for original financial statements. The PostgreSQL schema and its lifecycle implement [ADR-007](../../docs/adr/007-document-lifecycle-and-deletion.md).

- `documents.documents` identifies a document by tenant ID and document ID. It stores lifecycle status, creation time, an optional retention deadline, and deletion request and completion timestamps.
- `documents.document_versions` keys original-file metadata by tenant ID, document ID, and a positive version number. A composite foreign key ties each version to its tenant's document. Each version records its source, content type, byte size, SHA-256 checksum, and creation time. M1 initially models manual uploads.

Only the Documents owner uses this schema. Tenant identifiers come from the authorized Identity context. The schema enforces tenant consistency between its own rows, and the future service must scope every query by tenant. Original file bytes belong in private object storage. Extraction artifacts belong to the processing owner.

## PostgreSQL verification

Use a disposable PostgreSQL 17 database. Set `DATABASE_URL` to its administrative superuser connection and run these commands from the repository root.

```sh
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f infrastructure/docker/provision-documents-owner.sql
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c 'SET ROLE finsight_documents_owner' \
  -f services/documents/migrations/0001_create_documents.sql
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f services/documents/tests/schema.sql
```

The schema suite rolls back its synthetic records. CI also applies the migration after provisioning the M0 schemas. API access, object storage, and runtime credentials are introduced with the corresponding implementation tickets.

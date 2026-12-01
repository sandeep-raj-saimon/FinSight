# ADR-007 — Document lifecycle and deletion

**Status:** Accepted for the M1 metadata model in [#20](https://github.com/sandeep-raj-saimon/FinSight/issues/20).

## Ownership and metadata

The Documents module owns metadata for uploaded originals. It stores documents scoped to a tenant and source metadata for each numbered version. The service treats version metadata as append-only, and its runtime role will use insert and select privileges for versions. A version must reference a document in its own tenant. The calling API resolves the tenant through Identity according to [ADR-003](003-tenant-isolation-and-database-ownership.md). Every lookup and mutation uses that tenant. The schema uses opaque tenant identifiers and composite keys to enforce tenant consistency within Documents.

Version metadata records the source, content type, byte size and SHA-256 checksum. A checksum describes a particular file and may recur. Original bytes live in private object storage. Extraction artifacts belong to the processing owner and reference the original through an authorized interface. The upload and storage strategy, including object references and cleanup after interrupted writes, belongs to ADR-006.

## Lifecycle

| State | Meaning | Allowed transitions |
| --- | --- | --- |
| `pending` | The upload has started. No original is available for access. | `available`, `failed`, `deleting` |
| `available` | The original passed validation, its bytes are durable, and its version metadata is committed. | `deleting` |
| `failed` | The attempt failed. The document remains unavailable. | `deleting` |
| `deleting` | The owner recorded the authorized deletion request. Access is revoked and cleanup can be retried. | `deleted` |
| `deleted` | The owner confirmed cleanup and recorded completion. | Terminal |

The upload workflow records the version and marks the document available in one database transaction after validation and successful object persistence. Retries must handle interrupted writes according to ADR-006. Access to originals, including download and any later processing access, requires an authorized tenant request and current `available` state. [#26](https://github.com/sandeep-raj-saimon/FinSight/issues/26) must enforce this at the point of access. Any delivery mechanism that can outlive a state check must preserve revocation when deletion begins.

The deletion workflow commits `deleting` before starting cleanup. Cleanup retries act on the same original. The workflow confirms that all outstanding writes have finished or been fenced before its final cleanup check. It treats an absent object as success once no late write can recreate it, and records `deleted` only after confirming cleanup. ADR-006 must specify how uploads and cleanup coordinate this check. The schema prevents retries or late upload completion from reopening a deleting or deleted document. [#27](https://github.com/sandeep-raj-saimon/FinSight/issues/27) implements authorization, cleanup, and audit. The request and completion timestamps record lifecycle milestones. The deletion workflow also records the audit evidence required by the [data handling baseline](../security/financial-data-handling.md).

The metadata schema accommodates an optional retention deadline. Launch requires approved retention durations, expiration, and backup and restore handling. Deletion propagation to later owners follows their approved policies and preserves authorized provenance as specified by the [data handling baseline](../security/financial-data-handling.md).

## Verification

[#20](https://github.com/sandeep-raj-saimon/FinSight/issues/20) verifies tenant-consistent version references, unique document and version identities, metadata constraints, and lifecycle transitions in PostgreSQL. Later implementation tickets verify upload failure, cross-tenant authorization, revocation at deletion request, and cleanup retry through the service interfaces.

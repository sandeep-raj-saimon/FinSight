# Identity

The identity module of the Go API owns users, tenants, and memberships. In M0, a tenant is a personal workspace. An Auth0 identity maps to one FinSight user, who belongs to one personal workspace as its owner. Shared workspaces and other roles require a later model change.

```mermaid
erDiagram
    USER ||--o| TENANT : owns
    USER ||--o| MEMBERSHIP : holds
    TENANT ||--o| MEMBERSHIP : authorizes
    USER {
        uuid id PK
        text issuer
        text subject
        text status
        timestamptz created_at
    }
    TENANT {
        uuid id PK
        uuid owner_user_id FK
        text kind
        text status
        timestamptz created_at
    }
    MEMBERSHIP {
        uuid tenant_id PK,FK
        uuid user_id PK,FK
        text role
        text status
        timestamptz created_at
    }
```

## Constraints and lifecycle

- A unique, case-sensitive `(issuer, subject)` identifies the user. Validate these claims against the configured provider before using them. FinSight generates opaque UUIDs. Emails, credentials, and provider tokens are outside this model.
- A unique `owner_user_id` prevents duplicate personal workspaces. The membership primary key prevents duplicate memberships. The composite foreign key from membership `(tenant_id, user_id)` to tenant `(id, owner_user_id)` ensures the member is the owner of that workspace. These constraints have backing indexes. The identity lookup uses the issuer/subject index and the workspace lookup uses the owner index.
- The user starts `active` and may be `disabled`. The workspace starts `active` and may be `archived`. The membership starts `active` and may be `revoked`. Each row is preserved when access is withdrawn. The API must require all three records to be active and must deny access if any is missing or inactive.
- Bootstrap inserts the user, workspace and membership in one transaction. The database constrains each relationship to at most one row. The application transaction ensures all three are present when first sign-in succeeds. Existing disabled, archived or revoked records still occupy their unique keys. Production database roles and request authorization are follow-up work under ADR-003 and [#17](https://github.com/sandeep-raj-saimon/FinSight/issues/17).

See [ADR-002](../../docs/adr/002-authentication-and-session-management.md) for the Auth0 boundary and retry behavior.

## Migration and checks

Apply the [initial migration](migrations/0001_create_identity.sql) once to a fresh PostgreSQL 17 database using an identity schema owner. From the repository root, run the following against a disposable database using the existing PostgreSQL client connection settings.

```sh
psql -X -v ON_ERROR_STOP=1 -f services/identity/migrations/0001_create_identity.sql
psql -X -v ON_ERROR_STOP=1 -f services/identity/tests/schema.sql
```

The checks insert synthetic identities and roll back the fixtures. They cover owner lookup, uniqueness, cross-owner membership rejection, invalid roles and states, and preserved records after access is withdrawn. The [session API cases](../../packages/contracts/openapi/session-v1-verification.md) cover concurrent provisioning and authorization through the Go API when it is implemented.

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
- Bootstrap inserts the user, workspace and membership in one transaction. The database constrains each relationship to at most one row. The application transaction ensures all three are present when first sign-in succeeds. Existing disabled, archived or revoked records still occupy their unique keys. [ADR-003](../../docs/adr/003-tenant-isolation-and-database-ownership.md) defines the runtime grants and tenant authorization.

See [ADR-002](../../docs/adr/002-authentication-and-session-management.md) for the Auth0 boundary and retry behavior.

## Migration and checks

Follow the [database role setup](../../infrastructure/docker/README.md#application-database-roles) to apply the Identity migrations as `finsight_identity_owner`. The API connects as `finsight_identity_runtime`. From the repository root, run the schema test against a disposable database using the owner or a privileged fixture connection.

```sh
psql -X -v ON_ERROR_STOP=1 -f services/identity/tests/schema.sql
```

The checks insert synthetic identities and roll back the fixtures. They cover owner lookup, uniqueness, cross-owner membership rejection, invalid roles and states, and preserved records after access is withdrawn. The [session API cases](../../packages/contracts/openapi/session-v1-verification.md) cover concurrent provisioning and authorization through the Go API.

Set `FINSIGHT_IDENTITY_TEST_DATABASE_URL` to the Identity runtime login and `FINSIGHT_IDENTITY_TEST_FIXTURE_DATABASE_URL` to the privileged fixture login when running the database-backed Go tests. Use a disposable database for both connections. The fixture login changes lifecycle states so the tests can verify denial through the runtime login.

## Tenant authorization

Session lookup resolves an active workspace from verified issuer and subject on each request. New protected handlers can use `session.NewAuthorization(validator, store).RequireWorkspace(scope, handler)` and get the verified session with `session.WorkspaceFromContext(ctx)`. Use `Session.Workspace.ID` to scope resource lookup in the owner. Return `Authorization.ResourceNotFound` for missing and other-workspace resources when existence is private. The service correlates authorization failures with the opaque `X-Request-ID` response header.

## Run the API

Use the Go toolchain in [`go.mod`](go.mod). Set the environment variables from [`.env.example`](.env.example) with the nonproduction Auth0 issuer, API audience, and confidential web client ID. The issuer is the exact HTTPS issuer from Auth0, including its trailing slash. Use the `finsight_identity_runtime` connection and enable TLS in deployed environments. In `services/identity`, run:

```sh
go run ./cmd/finsight-api
```

The API listens on `127.0.0.1:8080` by default. It expects a FinSight access token and returns private, uncached session responses. The setup guide for the [Next.js app](../../apps/web/README.md) covers hosted sign-in, token settings and local sign-out.

For Go verification, run `go vet ./...`, `go test -race ./...` and `go build ./...` from this directory. Set `FINSIGHT_IDENTITY_TEST_DATABASE_URL` against a separate disposable PostgreSQL database with the identity migration applied to include the concurrent provisioning and membership tests. These tests create synthetic rows.

## Health probes

- `GET /healthz` returns `200` when the API listener responds. Use it for liveness so a database outage after startup does not trigger API restarts. The API still checks the database before opening its listener.
- `GET /readyz` returns `200` when the identity database is writable and the runtime role can read and insert into the required identity tables. It returns `503` if those requirements fail or the one-second check times out. Use it to decide whether to route requests to an API instance.

Probes require no access token. Responses are uncached and contain only `{"status":"ok"}` or `{"status":"unavailable"}`. `HEAD` returns the same status with an empty body. Other methods return `405` with `Allow: GET, HEAD`. The API obtains and caches Auth0 signing keys as needed to verify session requests. Probe traffic stays independent of the identity provider. The [OpenAPI contract](../../packages/contracts/openapi/session-v1.yaml) defines the `GET` responses.

# Local PostgreSQL

Install Docker with the Compose plugin and start the Docker engine. From this directory, copy the synthetic values in [`.env.example`](.env.example) to an ignored `.env` file if needed, then start PostgreSQL and wait for its health check.

```sh
test -e .env || cp .env.example .env
docker compose up --wait
```

With the example settings, Compose runs PostgreSQL 17 on `127.0.0.1:5432` and creates a database and bootstrap user named `finsight`. TCP connections require password authentication. Use this connection URI for host-side development with the synthetic credentials.

```text
postgresql://finsight:finsight-local-only@127.0.0.1:5432/finsight?sslmode=disable
```

Compose requires nonempty `FINSIGHT_POSTGRES_DB`, `FINSIGHT_POSTGRES_USER` and `FINSIGHT_POSTGRES_PASSWORD` before it starts PostgreSQL. It reads them from `.env`, a file supplied with `--env-file`, or exported shell variables. Exported variables override file values. If an existing `.env` relies on the former defaults, fill its missing settings from `.env.example` while retaining its overrides and the credentials used by its existing PostgreSQL volume. Run `docker compose config --quiet` to validate the configuration without printing interpolated values. `FINSIGHT_POSTGRES_PORT` is optional and defaults to `5432`. If that port is occupied, set `FINSIGHT_POSTGRES_PORT=5433` and update your client URI.

The bootstrap user has administrative privileges in this local database. Application runtime credentials are configured with the owning service. See the [repository configuration conventions](../../README.md#configuration-and-secrets) for CI and deployed environments.

Run `docker compose ps` to check health or `docker compose logs postgres` to diagnose startup. Run `docker compose down` to stop the database. The named volume retains data across restarts and container recreation. Database name, user, password and initial authentication settings apply when the volume is first created. Change credentials inside PostgreSQL for an existing database.

## Application database roles

From the repository root, connect `psql` to the FinSight database as its provisioner using the usual PostgreSQL client connection settings. Run the role setup before applying the service migrations.

```sh
psql -X -v ON_ERROR_STOP=1 -f infrastructure/docker/provision-m0-roles.sql
```

On a fresh database, run both migrations for each owner. The provisioner must be able to `SET ROLE` to each schema owner.

```sh
psql -X -v ON_ERROR_STOP=1 -c 'SET ROLE finsight_identity_owner' \
  -f services/identity/migrations/0001_create_identity.sql \
  -f services/identity/migrations/0002_grant_identity_runtime.sql
psql -X -v ON_ERROR_STOP=1 -c 'SET ROLE finsight_web_owner' \
  -f apps/web/migrations/0001_create_web_sessions.sql \
  -f apps/web/migrations/0002_grant_web_runtime.sql
```

For an existing FinSight database, the provisioner script adopts the existing M0 schemas and tables. Run `0002` for each schema that already applied `0001`. Apply both migrations for a new schema.

Prepare the two runtime passwords through the provisioner or with `\password finsight_identity_runtime` and `\password finsight_web_runtime` in `psql`. Update the web and Go connection settings before restarting either application. The web `0002` migration retires session-table access for the previous `finsight_web_local` login. Plan the credential switch and migration together so an upgraded web instance starts with `finsight_web_runtime`. See [ADR-003](../../docs/adr/003-tenant-isolation-and-database-ownership.md) for the access policy.

## Checks

Run the configuration regression check from the repository root. It requires the Compose plugin and works without the Docker engine.

```sh
sh infrastructure/docker/test-config.sh
```

Run the startup and persistence smoke test from the repository root with the Docker engine running.

```sh
sh infrastructure/docker/test-postgres.sh
```

The test uses a separate Compose project, dynamically assigned loopback port and disposable volume. It waits for startup, checks password rejection and verifies that a row survives container recreation. It removes its own resources on exit.

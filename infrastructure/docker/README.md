# Local PostgreSQL

Install Docker with the Compose plugin and start the Docker engine. From this directory, start PostgreSQL and wait for its health check.

```sh
docker compose up --wait
```

Compose runs PostgreSQL 17 on `127.0.0.1:5432`. The default database and bootstrap user are both `finsight`. TCP connections require password authentication. The synthetic local password is `finsight-local-only`. Use this connection URI for host-side development.

```text
postgresql://finsight:finsight-local-only@127.0.0.1:5432/finsight?sslmode=disable
```

Copy [`.env.example`](.env.example) to `.env` to override the database, bootstrap credentials or host port. Compose reads these values from the shell or local `.env`. If port 5432 is occupied, set `FINSIGHT_POSTGRES_PORT=5433` and update your client URI. The bootstrap user has administrative privileges in this local database. Application runtime credentials are configured with the owning service.

Run `docker compose ps` to check health or `docker compose logs postgres` to diagnose startup. Run `docker compose down` to stop the database. The named volume retains data across restarts and container recreation. Database name, user, password and initial authentication settings apply when the volume is first created. Change credentials inside PostgreSQL for an existing database.

## Smoke test

Run the smoke test from the repository root.

```sh
sh infrastructure/docker/test-postgres.sh
```

The test uses a separate Compose project, dynamically assigned loopback port and disposable volume. It waits for startup, checks password rejection and verifies that a row survives container recreation. It removes its own resources on exit.

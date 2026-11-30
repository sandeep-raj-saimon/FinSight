# FinSight web app

The Next.js app owns the browser session and calls the [Go identity API](../../services/identity/README.md) from the server. Use Node.js 24 and PostgreSQL 17 for development.

## Nonproduction Auth0

Use the settings in [ADR-002](../../docs/adr/002-authentication-and-session-management.md). Create the nonproduction Regular Web Application and API in the nonproduction tenant. Enable the hosted email and password connection, Authorization Code and Refresh Token grants, and allow offline access for the API. Register the exact application origin and callback URL. For the example origin, register `http://localhost:3000/auth/callback` as the callback. Use the `access_token` dialect, RS256, and the two user-delegated session scopes. Require the explicit FinSight web client grant and deny machine access. Configure the approved token and session lifetimes.

Create `.env.local` from [`.env.example`](.env.example). Set the Auth0 settings with the nonproduction values. Generate independent 32-byte hexadecimal values for `AUTH0_SECRET` and `FINSIGHT_WEB_SESSION_KEY`, for example with `openssl rand -hex 32` for each. The first protects SDK cookies and the second encrypts stored session payloads. Use the same two values across replicas of the same web environment. A change to either value invalidates existing sessions. Configure `FINSIGHT_API_BASE_URL` as an HTTPS origin in deployed environments.

## Database and startup

Follow the [PostgreSQL role and migration setup](../../infrastructure/docker/README.md#application-database-roles). Apply the web session migrations as `finsight_web_owner` and set `FINSIGHT_WEB_DATABASE_URL` to the `finsight_web_runtime` connection. Use TLS for deployed database connections. Exclude callback query strings, authorization headers and cookies from deployed ingress logs. Run from this directory.

```sh
npm ci
npm run dev
```

Open the origin configured in `APP_BASE_URL`, sign in with a synthetic account, and verify that the overview loads. Use **Sign out** on the overview to end the FinSight session. An explicit subsequent login may reuse the upstream Auth0 session.

## Checks

Run `npm test` and `npm run build`. To exercise the database-backed tests, set `FINSIGHT_WEB_TEST_DATABASE_URL` to the `finsight_web_runtime` connection on a disposable database with both owners' migrations applied. CI verifies the role's identity table access is denied.

For hosted verification, follow the [nonproduction checklist](../../packages/contracts/openapi/session-v1-verification.md#hosted-nonproduction-verification). Expired rows are inaccessible and each new login clears a bounded batch. Owners can delete remaining expired rows with `DELETE FROM web_sessions.sessions WHERE expires_at <= statement_timestamp()` under their approved retention schedule.

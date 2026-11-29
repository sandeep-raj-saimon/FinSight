# ADR-002 — Authentication and session management

**Status:** Accepted for M0 implementation and nonproduction verification. [Approval scope](https://github.com/sandeep-raj-saimon/FinSight/issues/16#issuecomment-7250769965).

## Context

M0 delivers hosted registration and sign-in, a protected Next.js dashboard, and sign-out. [ADR-001](001-service-boundaries-and-deployment.md) assigns application identity and tenant membership to the Go API. This decision defines how an authenticated browser session reaches that API.

## Decision

### Sign-in and web session

- Use Auth0 Universal Login with an Auth0 database email and password connection. Use separate nonproduction and production tenants, each with its own confidential Regular Web Application and API audience. Enable Authorization Code Flow with PKCE and Refresh Token for the web application. Use the Auth0 SDK's callback validation.
- Next.js owns the web session. Its cookie contains an opaque session reference and uses `HttpOnly`, `SameSite=Lax`, and `Secure` in deployed HTTPS environments. Next.js stores tokens server-side in its own PostgreSQL schema with a separate runtime role. The application API and web-session store access only the data they own.
- Request an Auth0 access token for the FinSight API audience. Next.js obtains and refreshes tokens on the server over HTTPS. Disable browser-facing token endpoints and keep tokens out of browser JavaScript, logs, telemetry and API response bodies. If renewal fails because authorization has expired, require sign-in again.
- Set the API access token lifetime to 10 minutes, the FinSight web session idle limit to 30 minutes and its absolute limit to 8 hours. Enable refresh-token rotation with a 45-minute idle limit and an 8-hour absolute limit. Check web-session expiry before refresh. Serialize refresh for each session across web instances, persist the current refresh token, and prevent a late write from restoring a signed-out session.
- Sign-out uses a same-origin, CSRF-protected web action. Delete the server-side FinSight session and expire its cookie before showing the signed-out page. Leave the Auth0 SSO and upstream identity-provider sessions intact. An explicit subsequent sign-in may reuse SSO. Local sign-out invalidates the web session. Already-issued access tokens are short-lived and expire separately.

### Request authentication and authorization

- Go accepts a user access token in the `Authorization: Bearer` header. Validate the signature against the configured issuer's keys with RS256, exact issuer, expected audience, expiry and applicable time claims, and a nonempty subject. Configure Auth0 to require an explicit user-delegated API grant for the FinSight web client and to deny client-credentials access to the API. Use the Auth0 `access_token` JWT dialect and verify that its `azp` claim matches the configured web client. Reject ID tokens and machine-to-machine tokens.
- Require `write:session` for bootstrap and `read:session` for lookup. The scopes permit the operation. Active FinSight membership determines workspace access.
- Map the validated issuer and subject to an internal user ID. Email is profile data and does not link accounts. Resolve the personal workspace and membership from PostgreSQL on each protected request. Treat caller-supplied tenant IDs, user IDs and roles as untrusted. Missing authentication returns `401`. A valid caller without the required scope or active access receives `403` with no workspace details.

### Personal workspace bootstrap

- After a successful Auth0 callback, Next.js calls `POST /api/v1/session/bootstrap` before showing the dashboard. The request carries only the access token. Create the user, personal workspace and owner membership in one transaction.
- Enforce a unique external identity key for issuer and subject, one personal workspace per owner, and one membership per user/workspace pair. Serialize concurrent bootstrap attempts for the same external identity using the database uniqueness guarantee. A competing request must wait for the first transaction or retry the transaction, then resolve the committed records. Return success only after commit.
- The creating request returns `201`. A repeat or concurrent request returns `200` with the same IDs after checking active access. A failed transaction leaves no partial state. Bootstrap must respect disabled users, archived workspaces and revoked memberships and must never recreate an existing user's access. Detailed constraints and lifecycle semantics belong to #15 and ADR-003.
- `GET /api/v1/session` is read-only. It returns the user and workspace for the shell. A valid identity with no FinSight record returns `409 SESSION_NOT_PROVISIONED`. Next.js can retry bootstrap before it renders the shell. A missing active membership for an existing user returns `403`.

The [M0 OpenAPI draft](../../packages/contracts/openapi/session-v1.yaml) defines the Go interface. Browser login redirects, the callback and sign-out are Next.js routes.

## Alternatives and trade-offs

Managing credentials in FinSight would require FinSight to implement registration, credential recovery and password or factor handling. Auth0 takes ownership of those flows and adds an external dependency. A server-side web-session store adds a storage dependency and permits FinSight to invalidate a session immediately on sign-out. This boundary leaves tenant access under FinSight's control.

## Verification and follow-up

Use the [session contract and integration cases](../../packages/contracts/openapi/session-v1-verification.md). Verify initial and refreshed token claims using the nonproduction Auth0 tenant during [#16](https://github.com/sandeep-raj-saimon/FinSight/issues/16). Coordinate membership and database access with [#15](https://github.com/sandeep-raj-saimon/FinSight/issues/15) and [#17](https://github.com/sandeep-raj-saimon/FinSight/issues/17), and route behavior with [#62](https://github.com/sandeep-raj-saimon/FinSight/issues/62).

Tracked in [#96](https://github.com/sandeep-raj-saimon/FinSight/issues/96). Implementation references include [Auth0's Next.js integration](https://auth0.com/docs/quickstart/webapp/nextjs), [Next.js SDK session storage](https://github.com/auth0/nextjs-auth0), [access token profiles](https://auth0.com/docs/secure/tokens/access-tokens/access-token-profiles), [Go API validation](https://auth0.com/docs/quickstart/backend/golang) and [logout session layers](https://auth0.com/docs/authenticate/login/logout).

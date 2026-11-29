# M0 session API verification

Use synthetic identities and the [OpenAPI examples](session-v1.yaml). The following are acceptance cases for the API, PostgreSQL integration and browser workflow.

| Case | Expected result |
|---|---|
| First sign-in with a valid user token | Bootstrap returns `201` and the session location. A read returns `200` with the same IDs. There is one user, one personal workspace and one owner membership. |
| Repeat bootstrap, including after the first HTTP response is lost | Return `200` with the same IDs and unchanged row counts. |
| Two concurrent first sign-ins for the same issuer and subject | Start both calls before either can commit. Expect one `201` and one `200` with identical bodies. Verify the database contains exactly one user, one workspace and one owner membership. |
| Failure between provisioning writes | No partial records persist. A later retry can complete and returns `201`. |
| Lookup before bootstrap | Return `409 SESSION_NOT_PROVISIONED`. Verify no rows are created by the lookup. |
| Missing, expired or invalid token | Both endpoints return `401 UNAUTHENTICATED` with the documented Bearer challenge. Cover wrong issuer, audience, signature or web client, ID tokens and machine-to-machine tokens. Verify no writes occur. |
| Provider key rotation | A token signed with a newly published key is accepted after key refresh. Unknown or mismatched keys do not authenticate. Key retrieval failures return a safe service error when verification cannot proceed. |
| Valid token missing the endpoint scope | Return `403 INSUFFICIENT_SCOPE` with a Bearer challenge. |
| Disabled user, archived workspace or revoked membership | Both endpoints return `403 ACCESS_DENIED`. Bootstrap never restores revoked access or returns workspace identifiers. |
| Two distinct identities with the same profile email | Separate users, workspaces and memberships. |
| Tenant, user or role values supplied by the caller | Bootstrap returns `400` for an unexpected body. Caller-supplied headers or parameters confer no access and never alter session workspace resolution. |
| Resource belongs to a different workspace | The owning lookup scopes the resource by the verified workspace. A missing resource and a resource owned by another workspace produce the same `404`. |
| Authorization failure telemetry | Correlate the denial with its server-generated `X-Request-ID`. Logs include the fixed failure classification and omit token, raw URL, and resource data. |
| Dependency outage | Return `503 SERVICE_UNAVAILABLE` when a required dependency is temporarily unavailable. Disclose no internal detail and permit safe bootstrap retry. |
| Browser happy path | Sign in through Auth0, provision the workspace, arrive at the authenticated empty dashboard, and sign out. A protected navigation after sign-out returns to the signed-out screen. Replaying the old cookie fails. |
| Browser session expiry and token forwarding | Refresh an API token server-side while the web session permits it. Return to sign-in if authorization expires and refresh fails. Verify browser JavaScript, responses and logs expose no provider tokens. |
| Browser sign-out protection | Verify a cross-origin sign-out attempt leaves the session intact. A valid same-origin sign-out clears the session and cookie. Auth0 SSO can be reused by an explicit subsequent sign-in. |
| Refresh races with another request or sign-out | Simultaneous requests share the current refresh token after one rotation. Refresh completion cannot restore a session deleted by sign-out. A browser request to the SDK token endpoint cannot obtain an access token. |

Every API response must include `Cache-Control: no-store`. Error responses expose only the documented error fields. These cases guide implementation and verification under [#15](https://github.com/sandeep-raj-saimon/FinSight/issues/15), [#16](https://github.com/sandeep-raj-saimon/FinSight/issues/16), [#17](https://github.com/sandeep-raj-saimon/FinSight/issues/17) and [#62](https://github.com/sandeep-raj-saimon/FinSight/issues/62).

## Hosted nonproduction verification

Use the Auth0 tenant settings and lifetimes in [ADR-002](../../../docs/adr/002-authentication-and-session-management.md), a synthetic user account, and a disposable database. Complete the browser happy path, expiry and sign-out cases against Universal Login. Verify that both the initial and refreshed access tokens use the configured issuer and audience, the FinSight web client `azp`, the approved user scopes and the configured lifetime. Verify the Auth0 API policy denies client-credentials access. Record which checks passed without copying tokens, cookies, credential values or user details into evidence.

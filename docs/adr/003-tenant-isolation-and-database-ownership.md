# ADR-003 — Tenant isolation and database ownership

**Status:** Accepted for M0. [Approval scope](https://github.com/sandeep-raj-saimon/FinSight/issues/17#issuecomment-7251418896).

## Context

M0 uses one PostgreSQL database for Go Identity and Next.js web sessions. Identity owns personal workspaces and membership. The web application owns the stored browser sessions. A signed token identifies a caller. The Identity database supplies the active workspace and role used to authorize each request.

## Decision

- Give `identity` and `web_sessions` separate schema owners and runtime credentials. The environment provisioner manages role creation and migration access. The application connection pools authenticate as their respective runtime roles. Only the owning component uses its objects. Other components use the owner’s interfaces, as specified by [ADR-001](001-service-boundaries-and-deployment.md).
- Give the Identity runtime schema usage plus `SELECT` and `INSERT` for users, tenants, and memberships. Keep state transitions privileged until the owning operations ship. Give the web runtime schema usage plus `SELECT`, `INSERT`, `UPDATE`, and `DELETE` for its session table. Restrict both runtime credentials to their respective schemas without ownership or role membership in the migration roles.
- Derive workspace context from the validated token’s issuer and subject plus a fresh database lookup of the active user, personal workspace, and membership. Check the required token scope before granting access. Authorize resource lookups using that workspace and the requested resource ID. Apply the same missing-resource response to nonexistent and other-workspace resources where the API hides existence.
- Use the session contract for missing authentication, insufficient scope, unprovisioned identities, and revoked access. First-login bootstrap remains an authorized exception to the active-membership lookup because it creates that membership. It checks any existing workspace and membership before returning a session, as specified by [ADR-002](002-authentication-and-session-management.md).
- Record authorization failures with a fixed classification and a server-generated correlation identifier. Keep token data, raw paths and errors, caller-supplied identifiers, and user and workspace information out of authorization telemetry.

## Verification

Use two synthetic identities to verify that user-controlled tenant fields cannot change the resolved workspace and that an unauthorized resource yields the same response as a missing one. Verify that runtime credentials can perform the approved operations on their own schemas and that PostgreSQL rejects cross-owner reads, inserts, updates, and deletes. Exercise fresh migrations and adoption of existing M0 schemas and preserve identity and web session records.

Tracked in [issue #17](https://github.com/sandeep-raj-saimon/FinSight/issues/17).

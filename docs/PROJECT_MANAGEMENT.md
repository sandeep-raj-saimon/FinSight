# FinSight project management

## Repository

- Repository: https://github.com/sandeep-raj-saimon/FinSight
- GitHub Issues are the source of truth for actionable work.
- GitHub Projects is the planning and reporting view.
- Architecture decisions and contracts live in `docs/`.

## Hierarchy

Use this hierarchy:

1. **Project** — FinSight
2. **Epic issue** — a major product or engineering workstream (titles begin with `[EPIC]`)
3. **Task issue** — one reviewable implementation or design outcome
4. **Pull request** — references the task issue and delivers the changes for review and merge

GitHub issue references in epic descriptions act as the initial parent/child index. Keep those lists updated when adding or splitting work.

## Workstreams

| Epic | Focus |
|---|---|
| [#1 Architecture and technical decisions](https://github.com/sandeep-raj-saimon/FinSight/issues/1) | Service boundaries, data ownership, eventing, AI access |
| [#7 Repository and developer foundation](https://github.com/sandeep-raj-saimon/FinSight/issues/7) | Monorepo, Codex guidance, local environment, CI |
| [#14 Identity, tenancy, and security foundation](https://github.com/sandeep-raj-saimon/FinSight/issues/14) | Identity, auth, tenant isolation, data protection |
| [#19 Document management and upload lifecycle](https://github.com/sandeep-raj-saimon/FinSight/issues/19) | Original documents, object storage, upload/download/delete |
| [#63 Asynchronous processing and observability](https://github.com/sandeep-raj-saimon/FinSight/issues/63) | Event contracts, outbox, workers, retries, tracing |
| [#40 Financial domain and canonical transaction ledger](https://github.com/sandeep-raj-saimon/FinSight/issues/40) | Transactions, statements, loans, reconciliation, calculations |
| [#41 Data connectors and ingestion workflows](https://github.com/sandeep-raj-saimon/FinSight/issues/41) | CSV, Gmail, SMS feasibility, Account Aggregator evaluation |
| [#42 AI intelligence and grounded financial assistant](https://github.com/sandeep-raj-saimon/FinSight/issues/42) | Extraction, embeddings, retrieval, governed queries, citations |
| [#43 Analytics and user experience](https://github.com/sandeep-raj-saimon/FinSight/issues/43) | Read models, dashboard, document and transaction UX |
| [#44 Quality, reliability, and production readiness](https://github.com/sandeep-raj-saimon/FinSight/issues/44) | E2E, load tests, security, deployment, backup/restore |

## GitHub Projects board configuration

Use [FinSight Engineering](https://github.com/users/sandeep-raj-saimon/projects/2/views/1) to track issues from this repository.

Recommended views:

- **Board** — grouped by Status; use for day-to-day execution.
- **Roadmap** — grouped by Epic/Workstream; use for sequencing.
- **Backlog** — table view sorted by Priority, then Workstream.
- **Current milestone** — filtered to the milestone currently being delivered.

Recommended fields:

| Field | Type | Values |
|---|---|---|
| Status | Single select | Backlog, Ready, In Progress, In Review, Blocked, Done |
| Priority | Single select | P0, P1, P2, P3 |
| Workstream | Single select | Architecture, Foundation, Identity, Documents, Processing, Finance, Ingestion, AI, Analytics/UI, Reliability |
| Estimate | Number | Relative effort points: 1, 2, 3, 5, 8 |
| Phase | Single select | M0 Design, M1 Foundation, M2 Document vertical slice, M3 Financial data, M4 AI assistant, M5 Hardening |

Use labels for issue type and technical area, not as a replacement for Status/Priority fields. Suggested issue-type labels: `type:epic`, `type:task`, `type:bug`, `type:spike`, `type:documentation`. Suggested priority labels only if you prefer labels instead of the Priority field.

## Delivery phases

### M0 — Architecture review
Resolve the architecture ADRs before implementation: service boundaries, canonical transaction ownership, extraction acceptance, messaging, and governed AI data access.

### M1 — Repository and platform foundation
Establish repository conventions, AGENTS.md, local dependencies, configuration, CI, identity, tenant isolation, and security baseline.

### M2 — First vertical slice: document lifecycle
Implement secure upload, object storage, metadata, retrieval/download, deletion, event publication, worker state, and observability. Demonstrate one uploaded document end-to-end before adding broad integrations.

### M3 — Financial data foundation
Add canonical transactions, CSV import, card statement and loan models, idempotency, reconciliation, and deterministic calculations.

### M4 — AI intelligence
Add extraction artefacts, document classification, chunking, embeddings, tenant-scoped retrieval, governed financial query tools, citations, and evaluation.

### M5 — Product and production hardening
Complete dashboard/transaction UX, analytics, security checks, E2E/load tests, deployment, backup/restore, and demo runbooks.

## Issue quality bar

Every implementation issue should include:

- Context and expected outcome
- Scope and explicit non-goals where useful
- Testable acceptance criteria
- Dependencies or blockers
- Relevant ADR/API/event-contract links
- Security and tenant-isolation considerations where applicable

Keep tasks small enough for one focused pull request. Avoid creating a separate service merely because a domain appears in the architecture; deployment boundaries should follow validated operational needs.

## Working agreement with Codex

- Work from one issue at a time.
- Read root `AGENTS.md` and linked design docs before coding.
- Ask for clarification when an issue conflicts with an accepted ADR.
- Do not silently expand scope or invent product requirements.
- Add tests and update docs/contracts in the same change.
- Follow the [GitHub issue lifecycle](../AGENTS.md#github-issue-lifecycle). Set **In Progress** when picking up an issue. Once the verified changes reach the default branch, set **Done** before closing the issue as **Completed**.

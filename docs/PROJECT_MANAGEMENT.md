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
| [#40 Financial domain and canonical transaction ledger](https://github.com/sandeep-raj-saimon/FinSight/issues/40) | Shared ledger, bank and card statements, reconciliation, loans, calculations |
| [#41 Data connectors and ingestion workflows](https://github.com/sandeep-raj-saimon/FinSight/issues/41) | CSV, Gmail, SMS feasibility, Account Aggregator evaluation |
| [#42 AI intelligence and grounded financial assistant](https://github.com/sandeep-raj-saimon/FinSight/issues/42) | Extraction, embeddings, retrieval, governed queries, citations |
| [#43 Analytics and user experience](https://github.com/sandeep-raj-saimon/FinSight/issues/43) | Unified dashboard, document and account UX, transaction and reconciliation review |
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
| Phase | Single select | M0, M1, M2.1, M2.2, M3, M4, M5, M6 (proposed board values) |

Use labels for issue type and technical area, not as a replacement for Status/Priority fields. Suggested issue-type labels: `type:epic`, `type:task`, `type:bug`, `type:spike`, `type:documentation`. Suggested priority labels only if you prefer labels instead of the Priority field.

## Immediate execution priority — frontend demo

The user has approved frontend-first execution. [Epic #106](https://github.com/sandeep-raj-saimon/FinSight/issues/106) is the current P0 delivery track. Production milestones remain release acceptance gates, not a mandatory implementation order. Do not block mock-backed UI work on production backend dependencies.

Start with #107 (typed mock API and synthetic fixtures) and reuse #62 (navigation/API conventions) and #108 (demo workspace). Then deliver #95 dashboard, #83 transactions, #93 bank accounts, #109 credit cards, #66 documents, #94 reconciliation, #110 loans, #111 assistant and #112 connections. Finish with #113 demo verification. Inspect existing issue status and code before selecting work; reuse completed work. Within the existing Codex lead workflow, independent screen subtasks can be delegated with exclusive write paths.

P0: demo track; P1: first real document-to-record vertical slice; P2: remaining real finance and AI integrations; P3: advanced connectors and infrastructure enhancements. Security, correctness and tests remain mandatory for real features. Mock APIs must be isolated from production mode, use synthetic data only, and visibly disclose simulated behavior. Do not deploy without required approval. Replace mock endpoints incrementally through typed adapters.

## Delivery milestones

Use the [product roadmap](product/roadmap.md) for release outcomes and exit criteria. M0 delivers the authenticated shell, M1 the document lifecycle, M2.1 credit card processing and M2.2 bank account processing. M3 delivers unified analytics and reconciliation, and M4 delivers the grounded assistant and completes the first public MVP. M5 covers financial expansion and M6 covers automated ingestion.

Use issue bodies to record the product milestone when native milestone or Project fields are unavailable. Keep epic checklists aligned with the issue bodies. Record provisional priority and estimate for new tasks. Set native Board fields after verifying the project schema and permissions.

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

- Use the [native Codex multi-agent workflow](CODEX_WORKFLOW.md). The lead owns one issue in implementation at a time and delegates independent subtasks to specialists.
- Read root `AGENTS.md` and linked design docs before coding.
- Ask for clarification when an issue conflicts with an accepted ADR.
- Do not silently expand scope or invent product requirements.
- Add tests and update docs/contracts in the same change.
- Follow the [GitHub issue lifecycle](../AGENTS.md#github-issue-lifecycle). Set **In Progress** when picking up an issue. Once the verified changes reach the default branch, set **Done** before closing the issue as **Completed**.

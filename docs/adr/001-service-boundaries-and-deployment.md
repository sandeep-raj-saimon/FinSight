# ADR-001 — Initial service boundaries and deployment strategy

**Status:** Proposed

## Context

The foundation milestone needs a web application, identity and tenant operations, and PostgreSQL. Later milestones add document management, asynchronous processing, financial records, and the grounded assistant. Each domain needs a clear owner from the moment it is introduced so that deployment changes preserve its data boundary.

## Decision

Start with two application deployments. Next.js serves the user interface and calls the Go API. The Go API starts with an identity module that owns users, tenants, and memberships. Use one PostgreSQL instance for application data in the foundation milestone. Hosting, session management, and tenant isolation details belong to ADR-005, ADR-002, and ADR-003 respectively.

| Milestone | Application deployments and additions |
|---|---|
| M0 — Application Foundation | Next.js web application and Go API with identity and tenancy. PostgreSQL runs as a supporting dependency. |
| M1 — Document Management | Add the document module to the Go API. Add private S3-compatible object storage for original files. |
| M2.1 — Credit Card Processing | Add the transaction and credit card modules and bank-compatible account and ledger contracts to the Go API. Introduce a Python document-processing worker and Kafka. |
| M2.2 — Bank Account Processing | Add the Bank Account module to the Go API and a bank parser to the existing worker. Debit card activity is represented in the bank account ledger. |
| M3 — Unified Financial Dashboard | Add reconciliation and analytics to the Go API. Analytics uses authorized domain query interfaces or owns projections from accepted financial records and reconciliation events. |
| M4 — AI Financial Intelligence | Introduce a separately deployed Python/FastAPI intelligence service. It calls governed financial APIs and maintains its own retrieval index. |

Loans and automated connectors enter in later milestones. The system design review tracks their logical boundaries and ownership. Evaluate an independent deployment when a module has a demonstrated scaling, isolation, or release need.

## Data access across boundaries

- Each logical owner controls its data, repository code, and migrations. A co-deployed Go module calls the owner's application interface. A separately deployed service calls an authorized API or consumes a published event.
- Every service reads and writes only its own database objects. A shared PostgreSQL instance provides separate access grants per owner. Use owner-specific runtime credentials and connection pools where modules own separate data. An event consumer writes projections only to its own storage.
- Prohibit cross-owner SQL joins, foreign keys, and direct reads and writes. Persist references as identifiers and use the owning service's interface when resolving them. The Next.js application accesses application data through APIs.

## Alternatives and trade-offs

Deploying every logical domain independently would allow more granular scaling and releases. It would also introduce network contracts, deployment pipelines, and more failure modes before the first authenticated workflow exists.

Putting all application code in one deployment would simplify startup, but would couple the browser-facing Next.js runtime with the Go application API. A small Go deployment keeps the early application modules together. The Python worker can scale and restart independently once document processing introduces workloads with distinct resource and failure characteristics.

## Verification

When a second data owner is introduced, verify that its runtime role can use its own tables and that PostgreSQL denies `SELECT`, `INSERT`, `UPDATE`, and `DELETE` against another owner's tables. Test that supported cross-owner operations succeed through the owner interface and reject unauthorized requests. Run these checks against the production-shaped grants in local integration tests and CI.

Tracked in [issue #6](https://github.com/sandeep-raj-saimon/FinSight/issues/6).

# FinSight service boundaries

[ADR-001](../adr/001-service-boundaries-and-deployment.md) describes the proposed deployment sequence. Each logical owner uses its own database grants and runtime role. Other domains use application interfaces, authorized APIs, or events. Persist references as identifiers and resolve them through the owning interface.

| Owner | Data and responsibilities | First delivery |
|---|---|---|
| Identity | Users, tenants, memberships and authorization context | M0 Go API |
| Documents | Private originals, metadata, versions and upload, download and deletion lifecycle | M1 Go API |
| Document processing | Classification, format-specific parsers, jobs, attempts and versioned extraction proposals with validation and provenance | M2.1 Python worker, bank parser in M2.2 |
| Transactions | Canonical account-scoped entries, source references, idempotent imports and audited corrections | M2.1 Go API with bank compatibility, extended in M2.2 |
| Credit card | Card account, billing cycles, statements, card obligations and payment status | M2.1 Go API |
| Bank account | Bank identity, account association, bank statements, periods and available opening and closing balances. Identifiable debit card activity belongs to this account’s ledger | M2.2 Go API |
| Reconciliation | Candidate and confirmed links, evidence and auditable decisions across legitimate entries | M3 Go API |
| Analytics | Deterministic aggregates, coverage metadata and any owned projections | M3 Go API |
| AI intelligence | Tenant-scoped retrieval index, governed financial query orchestration and citations | M4 Python/FastAPI |
| Loans | Terms, repayment schedules, allocation and simulations | M5 |
| Data connectors | Consent, credentials and synchronisation state | M6 |

Document processing publishes proposals through versioned contracts. Account domains validate account and statement fields, the ledger owns accepted entries, and owners publish authoritative events after acceptance. Reconciliation links entries without discarding either source. Analytics queries accepted records and effective links through allowed interfaces or projections. AI retrieves attributable documents and calls typed financial APIs with independently enforced authorization.

Shared account identity ownership, schema constraints and reconciliation cardinality remain proposed in [ADR-009](../adr/009-canonical-accounts-and-ledger.md).

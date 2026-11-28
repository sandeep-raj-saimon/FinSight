# FinSight product roadmap

The first public MVP is complete at M4. The milestones describe user-facing outcomes. Engineering epics group work by ownership.

| Milestone | Outcome | Exit criteria |
|---|---|---|
| M0 — Application Foundation | Deployed account access and authenticated shell | Registration, sign-in and sign-out work. Protected routes and tenant isolation are tested. CI passes and local development is reproducible |
| M1 — Document Management | Securely manage uploaded statements | Upload, list, preview or download and delete supported files. Test authorization and upload cleanup |
| M2.1 — Credit Card Processing | Review accepted card records and correct extracted fields | One documented card format, shared ledger contract that can represent bank accounts, provenance, correction UI and retry-safe imports |
| M2.2 — Bank Account Processing | Review bank statements and see their account entries and methods | One documented bank format, masked account association, unknown classification handling, balance validation where available, correction UI and repeat-import tests |
| M3 — Unified Financial Dashboard | Understand spending, income, cashflow and card obligations across covered accounts | Both sources contribute accepted records. Confirmed transfers and identified repayments are excluded from spending. Ambiguous matches are reviewable, coverage is visible, and aggregates reconcile to source records |
| M4 — AI Financial Intelligence | Ask grounded questions across accounts | Cross-account tools compute results deterministically. Citations, coverage, abstention, isolation and evaluation tests pass |
| M5 — Financial Expansion | Manage loans, EMIs, amortisation and prepayment scenarios | Deterministic loan calculations, loan payment reconciliation and additional financial sources such as manual CSV imports |
| M6 — Automated Ingestion | Manage authorised connections and scheduled synchronisation | Gmail ingestion and revocation, observable sync failures and recovery, and Account Aggregator and SMS feasibility assessments |

M2.1 can ship independently. M2.2 reuses shared account and ledger contracts. M3 requires accepted records from both statement types and agreed reconciliation and aggregate semantics. M4 requires governed financial APIs and usable extraction artifacts. Implementation can proceed in parallel against agreed contracts. Security, testing, observability and deployment run throughout.

See the [SDR’s detailed exit criteria](../architecture/system-design.md#19-product-delivery-roadmap) and [project management guide](../PROJECT_MANAGEMENT.md).

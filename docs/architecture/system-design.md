# FinSight — System Design Review (SDR)

- **Version:** 0.3
- **Date:** 28 November 2026
- **Status:** Product scope approved. Detailed implementation decisions remain subject to review.
- **Project:** FinSight
- **Repository:** github.com/sandeep-raj-saimon/FinSight

---

# 1. Executive Summary

FinSight is a personal financial intelligence platform that enables users to consolidate, understand and interact with their financial information.

The platform will ingest financial documents and transaction data from multiple sources, transform unstructured information into validated financial records, provide deterministic financial analytics, and enable natural-language interaction through an AI-powered financial assistant.

FinSight will follow an event-driven architecture with independently owned service boundaries and incremental, vertical-slice product delivery.

The system will prioritise:

- Financial data accuracy.
- Security and tenant isolation.
- Reliable asynchronous processing.
- Data provenance and traceability.
- Incremental product delivery.
- Operational visibility.
- Maintainability and extensibility.
- Grounded AI-generated responses.

Infrastructure and architectural complexity will be introduced according to product requirements rather than implemented prematurely.

# 2. Product Vision

FinSight is an AI-powered personal financial intelligence platform that transforms bank and credit card statements into verifiable records and actionable insights. Users can ask how much they spent across accounts, compare UPI with card purchases, inspect card payment evidence, or see which merchants account for most spending. Longer-term capabilities include loans, EMIs and prepayment scenarios.

Answers are grounded in accepted records or attributable documents and include relevant coverage limitations.

# 3. Scope

## 3.1 First Public MVP

Support one bank statement format and one credit card statement format. The initial institutions and formats remain open.

Users can register and authenticate, upload and manage both types of statements, track processing, review and correct extracted records, inspect transactions, view spending, income and cashflow across accounts, inspect statement balances and credit card due dates, review ambiguous reconciliation matches, and ask financial questions with inspectable evidence.

Bank statements may identify debit card purchases, UPI, transfers, salary and other income, ATM withdrawals, direct debits, refunds and credit card repayments. Missing payment methods stay unknown. The degree of classification depends on what the source actually provides.

## 3.2 Future Scope

- Loan and EMI management.
- Loan prepayment simulations.
- Loan payment reconciliation.
- Gmail-based document ingestion.
- SMS-based ingestion, subject to platform restrictions.
- Account Aggregator integrations, subject to eligibility and regulatory requirements.
- Subscription detection.
- Financial notifications.
- Advanced financial analytics.

## 3.3 Non-Goals

The initial system will not:

- Execute financial transactions.
- Initiate bank transfers.
- Provide regulated investment advice.
- Store internet banking credentials.
- Store OTPs, CVVs, full credit card numbers or full bank account numbers.
- Deploy a separate debit card microservice.
- Require every proposed microservice to be deployed from day one.
- Allow an LLM to directly modify authoritative financial records.
- Depend on automated bank integrations for MVP delivery.

# 4. Architectural Principles

## 4.1 Separation of Responsibilities

The system will maintain explicit boundaries between:

- Data acquisition.
- Document storage and lifecycle management.
- Document processing.
- Financial domain management.
- Financial analytics.
- AI intelligence.
- User experience.

Each domain must have clearly defined data ownership and responsibilities.

## 4.2 Vertical-Slice Development

Development will be organised around complete user-facing capabilities.

Every milestone must deliver a working product increment containing the required combination of:

- Frontend.
- Backend APIs.
- Persistence.
- Security.
- Testing.
- Observability.
- Deployment.

Technical epics represent ownership boundaries. Product milestones represent delivery outcomes.

## 4.3 Progressive Infrastructure Adoption

Infrastructure components must be introduced when justified by a product or operational requirement.

For example:

- PostgreSQL is introduced during application foundation.
- Object storage is introduced during document management.
- Kafka is introduced when asynchronous document processing is required.
- pgvector is introduced during financial intelligence development.
- Redis is introduced only when a demonstrated caching or coordination requirement exists.

## 4.4 Financial Correctness

Authoritative financial calculations must be deterministic.

LLMs may interpret questions and explain results but must not independently calculate authoritative balances, interest, repayment schedules or financial aggregates.

## 4.5 Data Ownership

Every authoritative record must have a single logical owner.

Services must not directly modify another service's owned data.

## 4.6 Failure-Aware Design

Distributed operations must assume:

- Duplicate event delivery.
- Temporary dependency failures.
- Worker restarts.
- Partial completion.
- Delayed processing.
- Out-of-order events where applicable.

Recovery mechanisms must be explicitly designed and tested.

# 5. Technology Stack

| Component | Technology |
|---|---|
| Repository strategy | Monorepo |
| Frontend | Next.js, TypeScript |
| Core backend services | Go |
| Document processing | Python, FastAPI |
| AI intelligence | Python, FastAPI |
| Relational database | PostgreSQL |
| Vector storage | pgvector |
| Object storage | MinIO locally, AWS S3 in deployed environments |
| Event streaming | Kafka |
| Caching | Redis, when required |
| API specification | OpenAPI |
| Local development | Docker Compose |
| CI/CD | GitHub Actions |
| Infrastructure provisioning | Terraform |
| Telemetry | OpenTelemetry |
| Operational dashboards | Grafana |
| Project management | GitHub Projects |
| Implementation workflow | Codex and GitHub pull requests |

Specific libraries, authentication providers, model providers, deployment platforms and orchestration technologies will be selected through Architecture Decision Records.

# 6. High-Level System Architecture

```mermaid
flowchart TD
    USER[User] --> WEB[Next.js web application]
    WEB --> API[Application API boundary]
    API --> ID[Identity and tenancy]
    API --> DOC[Document Service]
    API --> FIN[Financial backend]
    API --> AN[Financial analytics]
    API --> AI[AI Intelligence Service]
    B[Bank statement] --> DOC
    C[Credit card statement] --> DOC
    CONNECTOR[Data connectors in M6] --> DOC
    CONNECTOR --> FIN
    DOC --> S3[(Private object storage)]
    DOC --> DOCDB[(Document metadata)]
    DOC --> K[Kafka events]
    K --> P[Document Processing Service]
    P -->|Authorized retrieval| S3
    P --> E[(Versioned extraction artifacts)]
    P -->|Publishes proposals| K
    K -->|Delivers proposals| FIN
    FIN --> BA[Bank Account domain]
    FIN --> CC[Credit Card domain]
    BA --> T[Canonical Transaction Ledger]
    CC --> T
    T --> R[Reconciliation]
    T --> AN
    R --> AN
    AN --> READDB[(Analytics projections when needed)]
    FIN -->|Publishes accepted records| K
    K -->|Financial events when needed| AN
    E -->|Authorized artifact access| I[Document indexing and retrieval]
    I --> VECTOR[(pgvector)]
    AI --> I
    AI -->|Governed financial queries| AN
    AI -->|Governed domain queries| FIN
    ID --> IDDB[(Identity data)]
```

The diagram shows logical responsibilities and contract interactions. Deployment sequence and owner-specific data access are described in [Service boundaries](service-boundaries.md).

## 6.1 First deployable context

```mermaid
flowchart LR
    USER[User] --> WEB[Next.js web application]
    WEB -->|HTTPS application API| API[Go API: identity and tenancy]
    API -->|Identity runtime role| PG[(PostgreSQL: identity data)]
```

As the first release grows, the Go API hosts document management, canonical transactions, credit cards, bank accounts, reconciliation, and analytics as modules. The document-processing worker exchanges events and accesses authorized source documents. The intelligence service calls governed financial APIs and uses its own retrieval index. [ADR-001](../adr/001-service-boundaries-and-deployment.md) specifies the deployment sequence and data access rules.

# 7. Service Architecture

## 7.1 Frontend Application

**Technology:** Next.js and TypeScript.

Responsibilities:

- Authentication interface.
- Application navigation.
- Document upload and management.
- Processing status presentation.
- Transaction review and correction.
- Bank account, statement and credit card management.
- Cross-account dashboards with explicit metric scope and coverage.
- Reconciliation review with both entries and their source evidence.
- AI assistant.
- Account and integration settings.

The frontend must be developed alongside backend functionality.

Initial navigation:

- Overview.
- Documents.
- Transactions.
- Bank Accounts.
- Credit Cards.
- AI Assistant.
- Settings.

Hide unimplemented navigation. Add Bank Accounts in M2.2 and surface reconciliation review from Overview and Transactions in M3. See [Web application design](../product/web-design.md).

The frontend must support loading, empty, error and success states.

## 7.2 Identity Service

**Technology:** Go.

Responsibilities:

- User registration.
- Authentication.
- Session or token lifecycle.
- Tenant management.
- Membership management.
- Authorization context.
- Account lifecycle.

Owned entities:

- User.
- Tenant.
- Membership.
- Role.
- Session or identity-provider references.

The identity mechanism must support secure authentication without requiring the application to implement unnecessary custom authentication infrastructure.

## 7.3 Document Service

**Technology:** Go.

The Document Service manages original bank and credit card statements throughout their lifecycle.

Responsibilities:

- Upload validation.
- Object storage integration.
- Document metadata.
- Document versioning.
- Download authorization.
- Document deletion.
- Retention policies.
- Duplicate document detection.
- Document lifecycle events.

Owned entities:

- Document.
- DocumentVersion.
- DocumentSource.
- DocumentLifecycleState.

The Document Service must not:

- Extract financial transactions.
- Perform OCR.
- Generate embeddings.
- Calculate financial balances.
- Own canonical financial records.

Original documents will be stored in private S3-compatible object storage.

Object access must be tenant-authorized.

## 7.4 Document Processing Service

**Technology:** Python and FastAPI, with asynchronous workers.

Responsibilities:

- Document classification and format-specific bank and card parsers.
- PDF text extraction.
- OCR fallback.
- Layout and table extraction.
- Financial field extraction.
- Transaction extraction.
- Normalisation.
- Validation.
- Extraction confidence assessment.
- Processing job management.
- Extraction provenance.

Owned entities:

- ProcessingJob.
- ProcessingAttempt.
- ExtractionArtifact.
- ExtractionCandidate.
- ValidationResult.

Processing results are proposals rather than authoritative financial records.

The financial domain owner must validate and accept extracted information before it becomes canonical.

The original document and extracted artifact must remain traceable.

## 7.5 Transaction Service

**Technology:** Go.

The Transaction Service owns the canonical financial transaction ledger.

Responsibilities:

- Transaction ingestion.
- Transaction validation.
- Idempotent persistence.
- Transaction deduplication.
- Merchant normalisation.
- Category management.
- Transaction search.
- User corrections.
- Transaction provenance.
- Independent account, direction, payment method and financial purpose fields.
- Stable source identity and review of ambiguous overlaps within an account.

Owned entities:

- Transaction.
- Merchant.
- Category.
- TransactionSource.
- TransactionRevision.

Deduplication prevents repeated imports of the same account entry. Distinct source entries may represent the same movement of money across accounts and are preserved for reconciliation. Legitimate repeated purchases remain distinct even when their amounts match.

## 7.6 Credit Card Domain

**Technology:** Go.

Responsibilities:

- Credit card account management.
- Billing cycles.
- Statement management.
- Statement totals.
- Payment due dates.
- Minimum amount due.
- Payment status.
- Statement reconciliation.

Owned entities:

- CreditCardAccount.
- CreditCardStatement.
- BillingCycle.
- StatementPayment.

Credit card statements reference canonical transactions rather than maintaining independent authoritative transaction copies.

Initially, credit card functionality may be implemented as a bounded module within a financial backend service.

### Bank Account Domain

Owns tenant-scoped bank account identity and statement validation, source associations, periods and opening and closing balances when available. It calls the ledger interface for accepted account-scoped entries. Identifiable debit card activity belongs to the bank account ledger. Shared account contracts start in M2.1 and accommodate bank accounts in M2.2.

### Reconciliation

Owns proposed and confirmed links between distinct entries for owned-account transfers, credit card repayments and, where possible, refunds. Matching uses documented evidence and confidence. Ambiguous candidates require review. Confirm, reject and unmatch actions are tenant-authorized and auditable, preserve both ledger entries and prevent duplicate settlement.

## 7.7 Loan Domain

**Technology:** Go.

Responsibilities:

- Loan account management.
- Loan terms.
- EMI schedules.
- Interest and principal calculations.
- Repayment tracking.
- Prepayment simulations.

Owned entities:

- Loan.
- LoanTerms.
- RepaymentSchedule.
- LoanPayment.
- PrepaymentScenario.

Financial calculations must use decimal-safe arithmetic with explicit rounding and interest assumptions.

Loan functionality is outside the first public MVP.

## 7.8 Data Connector Service

Responsibilities:

- External source integration.
- Connection lifecycle management.
- Consent management.
- OAuth token management.
- Synchronisation scheduling.
- Incremental ingestion.
- Connector-specific deduplication.
- Connection revocation.

Potential connectors:

- Manual CSV import.
- Gmail.
- Account Aggregator.
- SMS ingestion.

Connectors submit documents or financial ingestion proposals through defined service contracts.

They must not bypass document ownership or directly write canonical financial records.

## 7.9 Analytics Service

Responsibilities:

- Consolidated spending and income, with account, method and category breakdowns.
- Recorded cashflow, with inflows, outflows and defined handling of internal movements.
- Coverage metadata for accounts, statement periods and unresolved classifications.
- Category breakdowns.
- Financial trends.
- Credit card summaries.
- Read-model maintenance.

Analytics derives results from accepted financial records and effective reconciliation links through domain interfaces or owned event projections.

Initially, analytics may use deterministic queries within the financial backend. A separate analytics deployment or event-driven read model will be introduced when justified.

## 7.10 AI Intelligence Service

**Technology:** Python and FastAPI.

Responsibilities:

- Document chunking.
- Embedding generation.
- Semantic retrieval.
- Keyword retrieval.
- Hybrid search.
- Question interpretation.
- Financial query tool orchestration.
- Answer generation.
- Source attribution.
- AI evaluation.

The AI service will not own authoritative financial records.

It must use governed financial APIs for structured financial questions.

# 8. Data Ownership and Storage

| Data | Logical owner | Initial deployment |
|---|---|---|
| Users, tenants, and memberships | Identity Service | Go API, M0 |
| Original documents and metadata | Document Service | Go API, M1 |
| Processing jobs and extraction artifacts | Document Processing Service | Python worker, M2.1 |
| Canonical transactions | Transaction Service | Go API, M2.1, extended in M2.2 |
| Credit card accounts and statements | Credit Card Domain | Go API, M2.1 |
| Bank accounts and statements | Bank Account Domain | Go API, M2.2 |
| Proposed and confirmed transaction links and match history | Reconciliation | Go API, M3 |
| Derived financial aggregates and projections | Analytics Service | Go API, M3 |
| Document embeddings and retrieval index | AI Intelligence Service | Python/FastAPI service, M4 |
| Loans and EMI schedules | Loan Domain | Go API, M5 |
| Connector credentials and state | Data Connector Service | To be determined for M6 |

## 8.1 Database Strategy

PostgreSQL will be the primary relational database.

During initial development, services may share a PostgreSQL instance while maintaining logically isolated databases or schemas and appropriate access controls.

Independent database infrastructure may be introduced as operational requirements evolve.

Cross-service database reads and writes are prohibited, including between modules within the same deployment. Only the owning service accesses its tables.

Cross-service dependencies must use defined application interfaces, APIs, or events. A service can query a projection it maintains from published events.

## 8.2 Monetary Representation

Financial values must use:

- Fixed-precision decimal representations or integer minor units.
- Explicit currency codes.
- Documented rounding rules.
- Explicit transaction direction.
- Defined date and timezone semantics.

Floating-point arithmetic must not be used for authoritative monetary calculations.

## 8.3 Data Provenance

Accepted financial records must retain appropriate source references, including:

- Source document identifier.
- Extraction artifact identifier.
- Source page or relevant location, where available.
- Extraction version.
- Ingestion source.
- Validation status.
- Correction history.

Provenance must support investigation and correction of inaccurate financial information.

## 8.4 Proposed financial data model

| Entity | Responsibility |
|---|---|
| FinancialAccount | Common tenant-scoped account identity and type |
| BankAccount | Bank-specific attributes |
| CreditCardAccount | Credit limit and billing attributes |
| PaymentInstrument | Optional identifiable instrument linked to an account |
| FinancialStatement | Statement period and source document, with details owned by the account domain |
| Transaction | Canonical account-scoped ledger entry |
| TransactionSource | Source document, page or row, extraction version and import provenance |
| TransactionLink | Reconciliation relationship, confidence and audit history |

A transaction distinguishes account type, amount and currency, direction with asset/liability semantics, payment method, financial purpose, posting date, transaction date when available, merchant and category. Classification and reconciliation each have their own status, confidence and correction history. Payment methods include debit card, credit card, UPI, bank transfer, ATM, direct debit and unknown. Purposes include expense, income, transfer, liability repayment, refund, withdrawal, fee, interest and unknown. Use masked identifiers and tenant-scoped associations. Ownership of shared identity, final schema, constraints and link cardinality require [ADR-009](../adr/009-canonical-accounts-and-ledger.md) and ERD review.

# 9. Core Workflows

## 9.1 Document Upload

1. User authenticates.
2. Frontend initiates document upload.
3. Document Service validates tenant context.
4. File type and size are validated.
5. Original document is stored in private object storage.
6. Document metadata is persisted.
7. A stable document identifier is returned.
8. Document availability is presented in the frontend.
9. When processing is enabled, a document event is published.

Object storage and database writes cannot be assumed to form a single atomic transaction.

Incomplete uploads and orphaned objects must be handled through reconciliation and cleanup mechanisms.

## 9.2 Asynchronous Document Processing

```mermaid
sequenceDiagram
    participant U as User
    participant W as Frontend
    participant D as Document Service
    participant S as Object Storage
    participant K as Kafka
    participant P as Processing Service
    participant F as Financial Service

    U->>W: Upload statement
    W->>D: Upload request
    D->>S: Store original document
    D->>D: Persist metadata and outbox event
    D-->>W: Return document ID
    D->>K: DocumentUploaded
    K->>P: Deliver event
    P->>S: Retrieve original
    P->>P: Extract and validate candidates
    P->>P: Persist extraction artifact
    P->>K: ExtractionCompleted
    K->>F: Deliver extraction proposal
    F->>F: Validate and accept records
    F->>K: FinancialRecordsAccepted
    W->>D: Query document status
    W->>F: Query accepted transactions
    W-->>U: Display financial information
```

Processing must not block the original upload request.

## 9.3 Extraction Review

When extracted information is incomplete, inconsistent or below an appropriate confidence threshold:

1. The extraction is marked as requiring review.
2. The frontend displays the relevant fields and source information.
3. The user confirms or corrects the values.
4. The financial domain validates the submitted information.
5. Accepted records are persisted.
6. Corrections are recorded with provenance.

Original extraction artifacts must not be silently overwritten.

## 9.4 Financial Query Workflow

1. User requests financial information.
2. The application validates tenant context.
3. The relevant financial API retrieves accepted records.
4. Deterministic calculations apply documented metric, date range, currency, timezone and rounding semantics.
5. Results include sources, represented accounts and periods, missing coverage and unresolved classifications.

### Spending and cashflow semantics

- Confirmed internal transfers between owned accounts are excluded from consolidated income and spending. Both entries remain inspectable.
- Identified credit card repayments reduce bank cash and settle card liability without counting as another purchase. A card purchase of INR 5,000, debit card groceries of INR 2,000 and UPI dining of INR 1,000 yield INR 8,000 in spending. An INR 5,000 bill repayment appears in cashflow, and INR 150,000 salary appears as income.
- ATM withdrawals affect bank cashflow. Cash spending may be unobserved.
- Link refunds to original purchases where possible. Document how dates and windows affect refunded spending before exposing the aggregate.
- Keep ambiguous entries reviewable. Do not silently confirm transfers or invent payment methods. Spending, income, cashflow, balances and liabilities are distinct. Partial coverage limits what can be said about savings or current liabilities.

### Reconciliation review

Present both legitimate entries, their source locations and reasons for the suggested match. Validate tenant scope, candidate eligibility and existing settlements before persisting a decision. Record match, rejection or unmatch history, and refresh affected read models without changing imported source entries.

## 9.5 AI Question Workflow

1. User submits a natural-language question.
2. AI service determines the required information.
3. Structured financial questions invoke governed financial tools.
4. Document-related questions invoke tenant-scoped retrieval.
5. Retrieved information is supplied to the model.
6. The model generates a grounded response.
7. The response includes supporting references and the accounts and periods covered, including relevant gaps.
8. Insufficient information results in an explicit limitation or abstention.

# 10. Event-Driven Architecture

Kafka will be introduced during asynchronous document processing.

## 10.1 Initial Event Contracts

Proposed events:

- DocumentUploaded.
- DocumentDeleted.
- DocumentProcessingRequested.
- DocumentProcessingStarted.
- ExtractionCompleted.
- ExtractionFailed.
- FinancialRecordsAccepted.
- FinancialRecordsRejected.
- TransactionCreated.
- TransactionUpdated.
- CreditCardStatementAccepted.
- Proposed domain events for bank statement acceptance and reconciliation decisions, with ownership and schemas subject to review.
- FinancialDataDeleted.

Event names and schemas must be finalised before implementation.

## 10.2 Event Envelope

Each event should include:

- Event ID.
- Event type.
- Schema version.
- Occurrence timestamp.
- Producer identity.
- Tenant identifier.
- Aggregate identifier.
- Correlation identifier.
- Causation identifier, where applicable.
- Event payload.

Events should contain references and the minimum information necessary for consumers.

Raw financial documents, credentials and unnecessary sensitive information must not be included in event payloads.

## 10.3 Delivery Semantics

The system will assume at-least-once event delivery.

Consumers must be idempotent.

Exactly-once business effects must not be assumed solely from Kafka delivery guarantees.

## 10.4 Transactional Outbox

Services publishing events associated with database changes should persist business state and outbox records within the same database transaction.

An outbox publisher will deliver pending events to Kafka.

Consumers must tolerate duplicate publication.

## 10.5 Retry and Dead-Letter Handling

Asynchronous consumers must implement:

- Bounded retries.
- Exponential backoff.
- Retryable and terminal error classification.
- Failure metadata.
- Dead-letter handling.
- Controlled replay.
- Idempotent recovery.

Replay operations must be authorized and auditable.

## 10.6 Ordering

Ordering requirements must be defined per domain.

Kafka partition keys should be selected according to the aggregate requiring ordered processing.

Consumers must account for stale or duplicate state transitions.

# 11. AI and RAG Architecture

## 11.1 Hybrid Information Access

FinSight will use two complementary information retrieval mechanisms.

**Unstructured retrieval**

Used for:

- Statement terms.
- Document descriptions.
- Financial clauses.
- Supporting evidence.
- Document-specific questions.

**Structured financial tools**

Used for:

- Spending totals.
- Transaction filtering.
- Statement balances.
- Due dates.
- Financial aggregates.
- Loan calculations.

## 11.2 Document Indexing

The indexing pipeline will:

1. Retrieve eligible extraction artifacts.
2. Normalise extracted text.
3. Split content into meaningful chunks.
4. Attach tenant and source metadata.
5. Generate embeddings.
6. Persist vectors and searchable metadata.
7. Maintain index versions.

pgvector will initially provide vector storage.

## 11.3 Retrieval

Retrieval must support:

- Tenant filtering.
- Document filtering.
- Semantic similarity.
- Keyword matching.
- Relevant metadata constraints.
- Source attribution.

Authorization constraints must be enforced before retrieved information reaches the model.

## 11.4 Governed Financial Tools

Example tools:

- get_monthly_spending
- search_transactions
- get_credit_card_statement
- get_payment_due_dates
- get_category_breakdown
- get_loan_summary
- simulate_loan_prepayment

Tools expose bounded, validated account, date and payment-method filters where applicable. Cross-account financial results use deterministic domain APIs and return coverage metadata and provenance.

The model must not have unrestricted SQL access.

## 11.5 Prompt Injection Protection

Uploaded documents must be treated as untrusted data.

Instructions contained inside documents must not override application policies or model instructions.

Tool authorization must be enforced by the application, independently of model output.

## 11.6 AI Evaluation

The evaluation framework must measure:

- Retrieval relevance.
- Financial answer accuracy.
- Citation correctness.
- Unsupported claim frequency.
- Appropriate abstention.
- Tenant isolation.
- Prompt injection resistance.
- Latency.
- Model usage and cost.

Evaluation datasets must use synthetic or appropriately authorized data.

# 12. Security Architecture

Financial information must be treated as sensitive throughout its lifecycle.

The [financial data handling baseline](../security/financial-data-handling.md) describes the controls and verification required as each milestone introduces sensitive data.

## 12.1 Authentication and Authorization

- Validate authentication on protected endpoints.
- Derive tenant context from trusted identity.
- Enforce resource ownership.
- Apply least-privilege access.
- Prevent cross-tenant access.
- Support secure session expiry and revocation.

## 12.2 Data Protection

- Encrypt network communication.
- Encrypt stored financial documents and databases.
- Use private object storage.
- Restrict object access through authorized application operations.
- Store secrets outside source control.
- Redact sensitive information from logs.
- Minimise stored personal information and any financial details included in logs, events and AI context.
- Use masked identifiers for bank and card account association. Never store full account/card numbers, CVVs, OTPs or banking credentials.

## 12.3 Upload Security

- Validate actual file signatures.
- Restrict supported file formats.
- Enforce upload size limits.
- Protect against malicious or malformed documents.
- Restrict parser resource consumption.
- Isolate untrusted document processing where appropriate.

## 12.4 Connector Security

- Request minimum required OAuth scopes.
- Encrypt connector credentials.
- Support connection revocation.
- Track consent.
- Restrict access to authorized financial information.
- Avoid unnecessary retention of unrelated messages.

## 12.5 Deletion and Retention

Document and account deletion workflows must consider:

- Original objects.
- Document metadata.
- Extraction artifacts.
- Canonical records.
- Derived analytics.
- Embeddings.
- Cached information.
- Backups and retention obligations.

Deletion propagation must be traceable.

Financial records with multiple valid sources require explicit deletion and provenance rules.

# 13. API Design

REST APIs will initially be used for synchronous application communication.

OpenAPI specifications must document:

- Request and response schemas.
- Authentication requirements.
- Error responses.
- Pagination.
- Filtering.
- Idempotency requirements.
- API versioning.

Proposed resource groups:

| Resource group | Responsibility |
|---|---|
| /api/v1/session and /api/v1/session/bootstrap | [M0 session lookup and workspace setup](../../packages/contracts/openapi/session-v1.yaml) |
| /api/v1/users | User management |
| /api/v1/documents | Document lifecycle |
| /api/v1/processing-jobs | Processing status |
| /api/v1/transactions | Financial transactions |
| /api/v1/bank-accounts | Bank accounts and statement information |
| /api/v1/credit-cards | Credit card accounts |
| /api/v1/reconciliation | Candidate links and review decisions |
| /api/v1/statements | Financial statements |
| /api/v1/analytics | Financial summaries |
| /api/v1/assistant | AI interaction |
| /api/v1/loans | Loan management |
| /api/v1/connectors | External integrations |

These are proposed API boundaries rather than final endpoint contracts.

# 14. Observability

OpenTelemetry will provide a common telemetry foundation.

## 14.1 Logging

Structured logs should include:

- Service name.
- Environment.
- Request identifier.
- Correlation identifier.
- Operation.
- Result.
- Error classification.

Sensitive financial values and credentials must not be logged.

## 14.2 Metrics

Relevant metrics include:

- API request rate.
- API latency.
- API error rate.
- Document upload success rate.
- Document processing duration.
- Extraction failure rate.
- Kafka consumer lag.
- Retry count.
- Dead-letter count.
- AI response latency.
- Model usage and cost.

## 14.3 Distributed Tracing

Trace context should propagate across synchronous API calls and asynchronous event processing.

Traces must support investigation of the complete document-to-financial-record workflow.

## 14.4 Service Health

Services must expose appropriate liveness and readiness endpoints.

Operational dashboards and alerting will evolve with each milestone.

# 15. Reliability and Failure Handling

| Failure scenario | Expected behaviour |
|---|---|
| Upload interrupted | Return actionable failure and clean up incomplete objects |
| Object storage unavailable | Reject or retry safely without marking upload successful |
| Kafka unavailable | Preserve pending outbox events |
| Duplicate event received | Avoid duplicate business effects |
| Worker crashes | Resume or retry processing safely |
| Unsupported document | Record terminal failure and explain it to the user |
| Low-confidence extraction | Request user review |
| Invalid financial candidate | Reject without modifying accepted records |
| AI provider unavailable | Return a controlled error without affecting financial data |
| Insufficient retrieval evidence | Abstain or explain missing information |
| Cross-tenant request | Deny access without leaking resource details |

# 16. Testing Strategy

## 16.1 Unit Testing

Cover:

- Financial calculations.
- Domain validation.
- State transitions.
- Normalisation.
- Authorization rules.
- Retry classification.

## 16.2 Integration Testing

Cover:

- PostgreSQL persistence.
- Object storage.
- API contracts.
- Kafka publication and consumption.
- Transactional outbox.
- Duplicate event handling.
- Extraction pipelines.

## 16.3 End-to-End Testing

Each product milestone must include end-to-end tests for its primary user workflow.

Examples:

- Register and access dashboard.
- Upload and download a document.
- Upload synthetic statements in both supported formats, correct records and inspect provenance.
- Repeat imports and retry a worker without duplicating entries. Retain distinct purchases of equal amounts.
- Review ambiguous transfers and repayments, confirm or undo a match, and verify adjusted summaries.
- Verify the INR 8,000 spending example, refunds, ATM withdrawals, unknown methods and incomplete coverage.
- View deterministic financial summaries.
- Ask an AI question and inspect supporting evidence.

## 16.4 Security Testing

Cover:

- Cross-tenant access, including source evidence, account data and reconciliation links.
- Invalid authentication.
- Malicious uploads.
- Unauthorized object access.
- Sensitive information leakage.
- Prompt injection.
- Connector revocation.

## 16.5 Performance Testing

Performance targets must be established using reproducible workloads and measured baselines.

Unsupported scalability claims must not be made.

# 17. Repository Structure

The [repository layout](../../README.md#repository-layout) describes the top-level directories and conventions. The tree below shows how the monorepo can grow as features are implemented.

```text
FinSight/
├── AGENTS.md
├── README.md
├── CONTRIBUTING.md
├── apps/
│   └── web/
├── services/
│   ├── identity/
│   ├── documents/
│   ├── document-processing/
│   ├── financial/
│   ├── intelligence/
│   └── connectors/
├── packages/
│   ├── contracts/
│   └── shared/
├── infrastructure/
│   ├── docker/
│   └── terraform/
├── docs/
│   ├── architecture/
│   │   ├── system-design.md
│   │   └── service-boundaries.md
│   ├── product/
│   │   ├── requirements.md
│   │   └── roadmap.md
│   ├── engineering/
│   │   └── standards.md
│   ├── adr/
│   └── runbooks/
├── tests/
│   ├── integration/
│   ├── e2e/
│   └── fixtures/
└── .github/
    ├── workflows/
    ├── ISSUE_TEMPLATE/
    └── pull_request_template.md
```

Directories will be introduced as their functionality is implemented.

Empty service scaffolding should not be created solely to match the target architecture.

# 18. Deployment Strategy

## 18.1 Local Development

Docker Compose will provide reproducible local infrastructure.

Initial dependencies:

- PostgreSQL.

Additional dependencies introduced by milestone:

- MinIO.
- Kafka.
- Observability components.
- Redis, if required.

## 18.2 Deployed Environments

Proposed environments:

- Local.
- Development.
- Production.

The initial deployed application should be available during M0.

Deployment complexity should remain proportional to the current application requirements.

Kubernetes is not an initial requirement.

## 18.3 CI/CD

GitHub Actions will automate:

- Formatting checks.
- Linting.
- Unit tests.
- Integration tests.
- Build verification.
- Container builds where applicable.
- Security checks.
- Deployment workflows.

## 18.4 Infrastructure as Code

Terraform will manage deployed infrastructure as it becomes necessary.

Infrastructure changes must be reviewable and reproducible.

# 19. Product Delivery Roadmap

## M0 — Application Foundation

**Product outcome:** A deployed application where users can register, log in and access an authenticated dashboard.

Deliverables:

- Architecture baseline.
- Monorepo conventions.
- AGENTS.md.
- Go backend foundation.
- Next.js application.
- PostgreSQL integration.
- User and tenant models.
- Authentication.
- Authorization.
- Application navigation.
- Dashboard empty state.
- CI pipeline.
- Initial deployment.
- Basic logging and health checks.

Exit criteria:

- Application is accessible in a deployed environment.
- Users can authenticate and log out.
- Protected routes enforce authentication.
- Tenant isolation is tested.
- CI checks pass.
- Local development is reproducible.

## M1 — Document Management

**Product outcome:** Users can securely manage financial documents.

Deliverables:

- Document Service.
- S3-compatible storage.
- Upload validation.
- Document metadata.
- Document listing.
- Upload progress.
- Document preview or authorized download.
- Document deletion.
- Error handling.

Exit criteria:

- Users can upload, view, download and delete supported documents.
- Documents are tenant-isolated.
- Original documents are stored durably.
- Upload and cleanup failure paths are tested.

## M2.1 — Credit Card Processing

**Product outcome:** Users can upload a credit card statement and review extracted transactions.

Deliverables:

- Kafka integration.
- Versioned event contracts.
- Transactional outbox.
- Processing workers.
- PDF extraction.
- OCR fallback where required.
- Initial credit card statement parser.
- Extraction artifact model.
- Bank-compatible shared account and canonical transaction contracts.
- Credit card statement model.
- Extraction validation.
- Transaction review and correction interface.
- Processing status interface.
- Retry and dead-letter handling.
- Distributed tracing.

Exit criteria:

- At least one documented statement format is supported.
- Uploaded statements are processed asynchronously.
- Accepted transactions are visible in the application.
- Users can correct extracted information.
- Duplicate delivery does not duplicate transactions.
- Financial records retain source provenance.
- End-to-end processing tests pass.

## M2.2 — Bank Account Processing

**Product outcome:** Users can upload and review a supported bank statement and see its associated account and ledger entries.

Deliver account and statement management, a format-specific bank parser on the shared worker, bank-specific statement validation, idempotent ledger acceptance, payment-method and purpose visibility, and review and correction with provenance.

Exit criteria include one documented bank format, tenant-scoped records, unknown classifications when evidence is missing, opening and closing balance validation where available, and repeat-import and correction tests. M2.1 can ship independently.

## M3 — Unified Financial Dashboard

**Product outcome:** Users can understand spending, income, cashflow and credit card obligations across covered accounts, and review ambiguous matches.

Deliverables:

- Transaction search and filtering.
- Merchant normalisation.
- Transaction categorisation.
- Spending aggregation.
- Monthly spending, income and cashflow summaries with date and account filters.
- Account and payment-method breakdowns, with incomplete coverage and unresolved classifications disclosed.
- Internal transfer and card repayment reconciliation, with auditable manual decisions.
- Category breakdowns.
- Statement balances.
- Payment due dates.
- Credit card dashboard.
- Deterministic calculation library.

Exit criteria:

- Financial summaries reconcile with accepted records.
- Monetary calculations are deterministic.
- Users can filter and inspect transactions.
- Dashboard values have explicit date and currency semantics.
- Both statement types contribute accepted records. Confirmed transfers and card repayments are excluded from consolidated spending and ambiguous matches can be reviewed.

## M4 — AI Financial Intelligence

**Product outcome:** Users can ask grounded cross-account questions and inspect sources and coverage.

Deliverables:

- AI Intelligence Service.
- Document chunking.
- Embedding generation.
- pgvector integration.
- Tenant-scoped hybrid retrieval.
- Governed financial query tools.
- Answer orchestration.
- Source citations.
- Conversational interface.
- AI evaluation dataset.
- Prompt injection safeguards.

Exit criteria:

- Cross-account financial questions use governed deterministic tools.
- Document questions include supporting evidence where available.
- Unsupported questions receive appropriate abstention.
- Retrieval respects tenant boundaries.
- AI evaluation results are reproducible.

Completion of M4 constitutes the first public MVP. The [product roadmap](../product/roadmap.md) tracks each release slice.

## M5 — Financial Expansion

**Product outcome:** Users can manage additional financial products.

Deliverables:

- CSV transaction import.
- Loan management.
- EMI tracking.
- Amortisation schedules.
- Prepayment simulation.
- Loan payment reconciliation.
- Expanded financial dashboards.

Exit criteria:

- Additional financial sources integrate with the canonical ledger.
- Loan calculations are deterministic and tested.
- Reconciliation does not create duplicate financial records.

## M6 — Automated Ingestion

**Product outcome:** Financial information can be synchronised from authorized external sources.

Deliverables:

- Connector framework.
- Gmail OAuth integration.
- Automated statement discovery.
- Synchronisation scheduling.
- Connection management interface.
- Connector revocation.
- Duplicate detection.
- Account Aggregator feasibility assessment.
- SMS ingestion feasibility assessment.

Exit criteria:

- Supported connectors ingest financial information reliably.
- Users can manage and revoke connections.
- Connector permissions are minimised.
- Synchronisation failures are observable and recoverable.

# 20. Implementation Dependencies

The following represents product release sequencing:

```mermaid
flowchart TD
    M0[M0: Application Foundation]
    M1[M1: Document Management]
    CARD[M2.1 Credit Card Processing]
    BANK[M2.2 Bank Account Processing]
    M3[M3: Financial Dashboard]
    M4[M4: Financial Intelligence]
    M5[M5: Financial Expansion]
    M6[M6: Automated Ingestion]

    M0 --> M1
    M1 --> CARD
    M1 --> BANK
    CARD -->|Shared account and ledger contracts| BANK
    CARD --> M3
    BANK --> M3
    M3 --> M4
    M4 --> M5
    M1 --> M6

    M4 --> MVP[First Public MVP]
```

The arrows show release outcomes and shared contracts. Teams can work against agreed interfaces before all dependencies are deployed. M4 needs governed financial query APIs and usable extraction artifacts.

Examples of parallel development:

- Frontend and backend development within every milestone.
- Document extraction and financial schema design.
- Financial analytics and transaction categorisation.
- Connector design after ingestion contracts stabilise.
- AI retrieval development after extraction artifacts become available.

Security, testing, observability and deployment are continuous engineering activities rather than final milestones.

# 21. Engineering Workflow

GitHub Projects will manage the engineering backlog.

Project fields:

- Status.
- Priority.
- Work Type.
- Estimate.
- Phase.
- Milestone.
- Start Date.
- Target Date.

Status workflow:

Backlog → Ready → In Progress → In Review → Done.

Technical epics will group related engineering responsibilities.

Milestones will group issues required to deliver complete product increments.

Every implementation ticket must include:

- Context.
- Scope.
- Acceptance criteria.
- Blocking dependencies.
- Security considerations where relevant.
- Testing expectations.
- Documentation requirements.

Codex will implement one reviewable ticket at a time.

Architecture changes must be documented through ADRs.

# 22. Definition of Done

A ticket is complete when:

- Acceptance criteria are satisfied.
- Required tests pass.
- Security requirements are addressed.
- Relevant API or event contracts are updated.
- Operational behaviour is observable where applicable.
- Documentation is updated.
- Code is reviewed.
- CI checks pass.
- No unnecessary architectural complexity is introduced.

A product milestone is complete when its primary user workflow works end to end in the designated deployed environment.

# 23. Architecture Decision Records

The following decisions require explicit ADRs.

| ADR | Decision | Required by |
|---|---|---|
| [ADR-001](../adr/001-service-boundaries-and-deployment.md) | Initial service boundaries and deployment strategy | M0 |
| [ADR-002](../adr/002-authentication-and-session-management.md) | Auth0 sign-in and FinSight session management | M0 |
| [ADR-003](../adr/003-tenant-isolation-and-database-ownership.md) | Tenant isolation and database ownership | M0 |
| ADR-004 | Repository and API conventions | M0 |
| ADR-005 | Initial hosting and deployment platform | M0 |
| ADR-006 | Document storage and upload strategy | M1 |
| [ADR-007](../adr/007-document-lifecycle-and-deletion.md) | Document lifecycle and deletion semantics | M1 |
| ADR-008 | Kafka topology and event contracts | M2.1 |
| [ADR-009](../adr/009-canonical-accounts-and-ledger.md) | Canonical account and ledger ownership, deduplication and linkage contracts | M2.1 |
| ADR-010 | Extraction acceptance and domain-event ownership for bank and card statements | M2.1–M2.2 |
| ADR-011 | Financial calculation and monetary representation | M2.1 |
| ADR-012 | Unified analytics, reconciliation and read-model semantics | M3 |
| ADR-013 | Governed AI financial tools | M4 |
| ADR-014 | Embedding and retrieval strategy | M4 |
| ADR-015 | LLM provider and financial data handling | M4 |
| ADR-016 | External connector security and consent | M6 |

ADR identifiers and titles are proposed conventions.

# 24. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Premature microservice complexity | Progressive deployment and modular boundaries |
| Slow product delivery | Vertical-slice development |
| Inaccurate financial extraction | Validation, provenance and user review |
| Duplicate financial transactions | Idempotency and reconciliation |
| AI-generated inaccurate calculations | Deterministic financial tools |
| Financial data leakage | Tenant isolation and least privilege |
| Unreliable asynchronous processing | Outbox, retries and controlled replay |
| Parser variability across institutions | Incremental format support and synthetic fixtures |
| Excessive infrastructure costs | Introduce infrastructure according to demand |
| Third-party connector restrictions | Manual upload as the initial ingestion mechanism |
| Model provider privacy risks | Data minimisation and provider evaluation |
| Architecture drift during AI-assisted development | AGENTS.md, ADRs, tests and PR reviews |

# 25. Open Decisions

The following implementation details remain unresolved:

1. Auth0 environment configuration, sign-in methods, and session and token lifetimes under [ADR-002](../adr/002-authentication-and-session-management.md).
2. Initial cloud hosting platform.
3. Initial physical service deployment boundaries.
4. PostgreSQL database and schema isolation approach.
5. First supported bank and credit card institutions and statement formats.
6. Handling of password-protected statements.
7. Document extraction libraries and OCR provider.
8. Initial LLM and embedding model providers.
9. Account identity, masked identifier matching, canonical schema, link cardinality, statement validation and overlap/deduplication rules.
10. User correction and audit history semantics.
11. Retention and deletion propagation policies.
12. Initial performance and availability objectives.
13. Monthly infrastructure and AI usage budget.
14. Reconciliation confidence thresholds and review policies.
15. Refund recognition, cashflow, currency and savings-rate semantics.

Decisions should be resolved before their corresponding implementation milestones, rather than blocking unrelated development.

# 26. Immediate Implementation Plan

The next development objective is M0.

Implementation sequence:

1. Finalise M0 architecture decisions.
2. Configure local PostgreSQL infrastructure.
3. Scaffold the Go backend and Next.js frontend.
4. Implement identity, tenancy, authentication and authorization.
5. Build the authenticated application shell.
6. Configure CI and deploy the initial application.
7. Verify the complete authentication workflow.

No document processing, Kafka infrastructure, vector indexing or AI functionality is required to complete M0.

# 27. Revision History

| Version | Description |
|---|---|
| 0.1 | Initial architecture-focused system design |
| 0.2 | Approved technology stack, vertical-slice delivery, early frontend development, credit card MVP, progressive infrastructure adoption and revised implementation milestones |
| 0.3 | Bank and credit card statements, common account and ledger contracts, cross-account reconciliation, unified dashboard and grounded financial intelligence |

---

**Guiding principle**

Deliver a working product early while maintaining clear architectural boundaries, financial correctness, security and production-grade engineering practices.

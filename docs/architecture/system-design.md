# FinSight — System Design Review (SDR)

**Version:** 0.2  
**Date:** 28 November 2026  
**Status:** Architecture baseline — pending final review  
**Project:** FinSight  
**Repository:** github.com/sandeep-raj-saimon/FinSight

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

FinSight aims to provide a unified interface for understanding personal finances across:

- Credit cards.
- Bank accounts.
- Financial statements.
- Payment transactions.
- Loans.
- EMIs.
- Spending patterns.
- Financial obligations.

Users should eventually be able to ask questions such as:

- How much did I spend on food last month?
- What is my current credit card outstanding balance?
- Which subscriptions am I paying for?
- When is my next credit card payment due?
- How much interest would I save by prepaying my loan?
- How has my monthly spending changed?

Responses must be grounded in accepted financial records or attributable source documents.

# 3. Scope

## 3.1 First Public MVP

The initial MVP will focus on credit card financial intelligence.

Users must be able to:

1. Register and authenticate.
2. Upload credit card statements.
3. View and manage uploaded documents.
4. Track document processing status.
5. Review extracted financial transactions.
6. Correct incorrectly extracted information.
7. View spending summaries and categories.
8. View statement balances and payment due dates.
9. Ask natural-language questions about their financial information.
10. Inspect supporting evidence for AI-generated answers.

## 3.2 Future Scope

- Bank statement processing.
- Loan and EMI management.
- Loan prepayment simulations.
- Automated payment reconciliation.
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
- Store OTPs, CVVs or full credit card numbers.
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
    USER[User] --> WEB[Next.js Web Application]
    WEB --> API[Application API Boundary]

    API --> ID[Identity Service]
    API --> DOC[Document Service]
    API --> FIN[Financial Domain Services]
    API --> ANALYTICS[Analytics Service]
    API --> AI[AI Intelligence Service]

    CONNECTOR[Data Connector Service] --> DOC
    CONNECTOR --> FIN

    DOC --> S3[Object Storage]
    DOC --> DOCDB[(Document Database)]
    DOC --> KAFKA[Kafka]

    KAFKA --> PROCESSOR[Document Processing Service]
    PROCESSOR --> S3
    PROCESSOR --> EXTRACT[(Extraction Artifacts)]
    PROCESSOR --> KAFKA

    KAFKA --> FIN
    FIN --> FINDB[(Financial Records)]
    FIN --> KAFKA

    KAFKA --> ANALYTICS
    ANALYTICS --> READDB[(Financial Read Models)]

    KAFKA --> AI
    AI --> VECTOR[(pgvector)]
    AI --> FIN
    AI --> ANALYTICS

    ID --> IDDB[(Identity Database)]
```

The diagram represents the target logical architecture.

It does not imply that every component must initially be deployed as an independent service.

## 6.1 First deployable context

```mermaid
flowchart LR
    USER[User] --> WEB[Next.js web application]
    WEB -->|HTTPS application API| API[Go API: identity and tenancy]
    API -->|Identity runtime role| PG[(PostgreSQL: identity data)]
```

As the first release grows, the Go API hosts document management, canonical transactions, credit cards, and analytics as modules. The document-processing worker exchanges events and accesses authorized source documents. The intelligence service calls governed financial APIs and uses its own retrieval index. [ADR-001](../adr/001-service-boundaries-and-deployment.md) specifies the deployment sequence and data access rules.

# 7. Service Architecture

## 7.1 Frontend Application

**Technology:** Next.js and TypeScript.

Responsibilities:

- Authentication interface.
- Application navigation.
- Document upload and management.
- Processing status presentation.
- Transaction review and correction.
- Credit card management.
- Financial dashboards.
- AI assistant.
- Account and integration settings.

The frontend must be developed alongside backend functionality.

Initial navigation:

- Overview.
- Documents.
- Transactions.
- Credit Cards.
- Loans.
- AI Assistant.
- Settings.

Features that are not yet implemented should be hidden or explicitly marked unavailable.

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

The Document Service manages the lifecycle of original financial documents.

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

- Document classification.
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

Owned entities:

- Transaction.
- Merchant.
- Category.
- TransactionSource.
- TransactionRevision.

Transactions extracted from different documents or connectors must be reconciled without creating unnecessary duplicate records.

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

- Spending aggregation.
- Cashflow summaries.
- Category breakdowns.
- Financial trends.
- Credit card summaries.
- Read-model maintenance.

Analytics must derive results from accepted financial records.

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
| Processing jobs and extraction artifacts | Document Processing Service | Python worker, M2 |
| Canonical transactions | Transaction Service | Go API, M2 |
| Credit card accounts and statements | Credit Card Domain | Go API, M2 |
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
4. Deterministic calculations are performed.
5. Results are returned with relevant dates, currency and source information.

## 9.5 AI Question Workflow

1. User submits a natural-language question.
2. AI service determines the required information.
3. Structured financial questions invoke governed financial tools.
4. Document-related questions invoke tenant-scoped retrieval.
5. Retrieved information is supplied to the model.
6. The model generates a grounded response.
7. The response includes supporting references where applicable.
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

Tools must expose bounded, validated parameters.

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
- Minimise stored personal information.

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
| /api/v1/auth | Authentication |
| /api/v1/users | User management |
| /api/v1/documents | Document lifecycle |
| /api/v1/processing-jobs | Processing status |
| /api/v1/transactions | Financial transactions |
| /api/v1/credit-cards | Credit card accounts |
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
- Upload a statement and review extracted transactions.
- View deterministic financial summaries.
- Ask an AI question and inspect supporting evidence.

## 16.4 Security Testing

Cover:

- Cross-tenant access.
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

## M2 — Financial Document Processing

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
- Canonical transaction model.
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

## M3 — Financial Dashboard

**Product outcome:** Users can understand spending and credit card obligations.

Deliverables:

- Transaction search and filtering.
- Merchant normalisation.
- Transaction categorisation.
- Spending aggregation.
- Monthly spending summaries.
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

## M4 — Financial Intelligence

**Product outcome:** Users can ask grounded questions about their financial information.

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

- Structured financial questions use governed tools.
- Document questions include supporting evidence where available.
- Unsupported questions receive appropriate abstention.
- Retrieval respects tenant boundaries.
- AI evaluation results are reproducible.

Completion of M4 constitutes the first public MVP.

## M5 — Financial Expansion

**Product outcome:** Users can manage additional financial products.

Deliverables:

- Bank statement processing.
- CSV transaction import.
- Loan management.
- EMI tracking.
- Amortisation schedules.
- Prepayment simulation.
- Payment reconciliation.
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
    M2[M2: Financial Document Processing]
    M3[M3: Financial Dashboard]
    M4[M4: Financial Intelligence]
    M5[M5: Financial Expansion]
    M6[M6: Automated Ingestion]

    M0 --> M1
    M1 --> M2
    M2 --> M3
    M3 --> M4
    M2 --> M5
    M1 --> M6

    M4 --> MVP[First Public MVP]
```

The roadmap is not a strict dependency chain.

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
| ADR-002 | Authentication and session management | M0 |
| ADR-003 | Tenant isolation and database ownership | M0 |
| ADR-004 | Repository and API conventions | M0 |
| ADR-005 | Initial hosting and deployment platform | M0 |
| ADR-006 | Document storage and upload strategy | M1 |
| ADR-007 | Document lifecycle and deletion semantics | M1 |
| ADR-008 | Kafka topology and event contracts | M2 |
| ADR-009 | Canonical transaction ownership and deduplication | M2 |
| ADR-010 | Extraction acceptance and domain-event ownership | M2 |
| ADR-011 | Financial calculation and monetary representation | M2 |
| ADR-012 | Financial analytics and read-model strategy | M3 |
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

1. Authentication provider and session strategy.
2. Initial cloud hosting platform.
3. Initial physical service deployment boundaries.
4. PostgreSQL database and schema isolation approach.
5. First supported credit card statement format.
6. Handling of password-protected statements.
7. Document extraction libraries and OCR provider.
8. Initial LLM and embedding model providers.
9. Financial record deduplication rules.
10. User correction and audit history semantics.
11. Retention and deletion propagation policies.
12. Initial performance and availability objectives.
13. Monthly infrastructure and AI usage budget.

Decisions should be resolved before their corresponding implementation milestones, rather than blocking unrelated development.

# 26. Immediate Implementation Plan

The next development objective is M0.

Implementation sequence:

1. Finalise M0 architecture decisions.
2. Establish repository conventions.
3. Commit the SDR and product roadmap.
4. Create AGENTS.md.
5. Configure local PostgreSQL infrastructure.
6. Scaffold the Go backend.
7. Scaffold the Next.js frontend.
8. Implement identity and tenant models.
9. Implement authentication and authorization.
10. Build the authenticated application shell.
11. Configure CI.
12. Deploy the initial application.
13. Verify the complete authentication workflow.

No document processing, Kafka infrastructure, vector indexing or AI functionality is required to complete M0.

# 27. Revision History

| Version | Description |
|---|---|
| 0.1 | Initial architecture-focused system design |
| 0.2 | Approved technology stack, vertical-slice delivery, early frontend development, credit card MVP, progressive infrastructure adoption and revised implementation milestones |

---

**Guiding principle**

Deliver a working product early while maintaining clear architectural boundaries, financial correctness, security and production-grade engineering practices.

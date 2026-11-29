# FinSight

FinSight is a personal finance platform that turns statements into records you can verify and answers you can trace back to the evidence. The first public MVP covers bank and credit card statements so you can see spending, cashflow and card obligations across recorded accounts.

## First release

The first public release supports one bank statement format and one credit card statement format.

1. **Upload a statement.** Sign in, manage uploaded statements, and track processing.
2. **Review your records.** Correct extracted fields against their sources and review ambiguous transfers or repayments.
3. **Understand activity across accounts.** See spending, income, cashflow, available balances and card due dates, with coverage gaps shown.
4. **Ask a question.** Ask “How much did I spend last month across my accounts?” and inspect the records and documents supporting the answer.

The longer-term roadmap includes loans, EMIs, loan prepayment scenarios and automated ingestion.

## How FinSight keeps answers grounded

Extracted data is validated before it becomes part of the financial ledger. Records retain links to their sources, and corrections are tracked. Financial services calculate balances and spending totals from accepted records. The AI assistant interprets questions, queries those services or retrieves relevant documents, and explains the results with supporting evidence. Access to records and documents is scoped to the user's tenant.

## Project status

FinSight is building its application foundation. The Go identity API and Next.js web app support account access and a personal workspace. Hosted sign-in requires a nonproduction Auth0 configuration for local verification.

The planned stack uses Next.js and TypeScript for the web app, Go for core services, Python and FastAPI for document processing and AI, and PostgreSQL for application data. S3-compatible storage, Kafka, and pgvector are introduced as document management, asynchronous processing, and retrieval come online.

## Local development

Start Docker and run these commands from the repository root.

```sh
cd infrastructure/docker
test -e .env || cp .env.example .env
docker compose up --wait
```

See the [local PostgreSQL guide](infrastructure/docker/README.md) for connection settings, shutdown and the persistence smoke test.

Apply the owner-specific migrations and start both applications using the [Go identity API guide](services/identity/README.md) and the [Next.js setup guide](apps/web/README.md). The web app calls the Go API with an Auth0 access token from the server-side session.

## Configuration and secrets

Each component documents its configuration variables, required settings and safe defaults alongside its code. Use a component-local `.env.example` with synthetic values for local development. Git ignores `.env` and `.env.*` files other than `.env.example`. Keep credentials and sensitive financial data out of committed examples, fixtures and source files.

CI uses synthetic credentials scoped to its test databases and dependencies. Deployed development and production environments supply their own settings and inject secrets at runtime from their secret store. Scope credentials to the component and environment that use them. Keep server-side secrets out of client bundles, build artifacts, logs and telemetry.

Components validate required settings before serving requests or starting work and exit with a clear error when settings are missing or invalid. Error messages identify the setting and the problem without exposing its value or dumping the environment. Local PostgreSQL applies required-setting validation when Docker Compose loads its configuration.

## Repository layout

| Directory | Contents |
|---|---|
| [`apps/`](apps/README.md) | User-facing applications, starting with the Next.js app in `apps/web`. |
| [`services/`](services/README.md) | Backend services and domain modules, including their data access code, migrations, and tests. |
| [`packages/`](packages/README.md) | Versioned API and event contracts and reusable code shared by multiple components. |
| [`infrastructure/`](infrastructure/README.md) | Docker Compose configuration for local dependencies and Terraform for deployed environments. |
| [`docs/`](docs/) | Architecture, decision records, project management, and operational documentation. |

Use lowercase kebab-case for service directories and shared package names. Name services after their business capability and packages after the contract or behavior they share. Follow the language's conventions for imports and source packages. Add component directories when they have code, contracts, or configuration to own.

## Pull request checks

The [CI workflow](.github/workflows/ci.yml) runs **M0 checks** on pull requests. It checks diff whitespace and shell syntax, validates the Compose configuration, tests PostgreSQL startup and persistence, and applies and tests the identity schema on PostgreSQL 17. CI also checks formatting, runs tests, and builds the Go API, tests and builds the Next.js app, and lints and bundles the session OpenAPI contract.

## Project documentation

- [System Design Review](docs/architecture/system-design.md) covers architecture, data ownership, security, and the product roadmap.
- [Project management guide](docs/PROJECT_MANAGEMENT.md) describes how work is organised into issues, epics, and pull requests.
- [Codex multi-agent workflow](docs/CODEX_WORKFLOW.md) covers starting the lead session, delegation, and GitHub delivery.
- [Product requirements](docs/product/requirements.md), [roadmap](docs/product/roadmap.md) and [web application design](docs/product/web-design.md).

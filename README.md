# FinSight

FinSight is a personal finance platform that turns statements into records you can verify and answers you can trace back to the evidence. It starts with credit cards so you can see where your money went, what you owe, and when your next payment is due.

## First release

The first public release is designed around a credit card statement workflow.

1. **Upload a statement.** Sign in, manage uploaded statements, and track their processing status.
2. **Review your transactions.** Check extracted details against the original statement and correct mistakes.
3. **Understand your spending.** See monthly totals by category, statement balances, and payment due dates.
4. **Ask a question.** Ask “How much did I spend on food last month?” and inspect the records or source documents supporting the answer.

The longer-term roadmap includes bank accounts, loans, EMIs, and loan prepayment scenarios.

## How FinSight keeps answers grounded

Extracted data is validated before it becomes part of the financial ledger. Records retain links to their sources, and corrections are tracked. Financial services calculate balances and spending totals from accepted records. The AI assistant interprets questions, queries those services or retrieves relevant documents, and explains the results with supporting evidence. Access to records and documents is scoped to the user's tenant.

## Project status

FinSight is building its application foundation. The repository contains the monorepo structure, system design, and project management documentation. The application and local development setup are scheduled for this milestone.

The planned stack uses Next.js and TypeScript for the web app, Go for core services, Python and FastAPI for document processing and AI, and PostgreSQL for application data. S3-compatible storage, Kafka, and pgvector are introduced as document management, asynchronous processing, and retrieval come online.

## Repository layout

| Directory | Contents |
|---|---|
| [`apps/`](apps/README.md) | User-facing applications, starting with the Next.js app in `apps/web`. |
| [`services/`](services/README.md) | Backend services and domain modules, including their data access code, migrations, and tests. |
| [`packages/`](packages/README.md) | Versioned API and event contracts and reusable code shared by multiple components. |
| [`infrastructure/`](infrastructure/README.md) | Docker Compose configuration for local dependencies and Terraform for deployed environments. |
| [`docs/`](docs/) | Architecture, decision records, project management, and operational documentation. |

Use lowercase kebab-case for service directories and shared package names. Name services after their business capability and packages after the contract or behavior they share. Follow the language's conventions for imports and source packages. Add component directories when they have code, contracts, or configuration to own.

## Project documentation

- [System Design Review](docs/architecture/system-design.md) covers architecture, data ownership, security, and the product roadmap.
- [Project management guide](docs/PROJECT_MANAGEMENT.md) describes how work is organised into issues, epics, and pull requests.

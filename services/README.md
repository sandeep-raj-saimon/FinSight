# Services

Name service directories after their capability in lowercase kebab-case, such as `identity` and `document-processing`. Each service keeps its domain logic, data access code, migrations, and tests together. Add a service directory with the functionality it owns.

Identity, documents, and financial modules can share the Go API deployment. Each logical service owns its data and exposes it through an application interface, API, or event. Only the owner reads or writes its tables. [ADR-001](../docs/adr/001-service-boundaries-and-deployment.md) describes the proposed deployment and data access boundaries.

See [service boundaries](../docs/architecture/service-boundaries.md) for bank and card statement ownership, the shared ledger, and reconciliation.

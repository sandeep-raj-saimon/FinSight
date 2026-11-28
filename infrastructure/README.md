# Infrastructure

Use `infrastructure/docker` for Docker Compose and local dependencies. Start with PostgreSQL and add object storage and Kafka when the corresponding application workflows need them.

Use `infrastructure/terraform` for deployed environments. Keep service-specific configuration requirements with the service and put environment wiring here. Commit configuration examples with safe values and supply credentials through the environment or a secret store.

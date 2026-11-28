# Shared packages

Use `packages/contracts` for versioned API and event schemas. The producer owns its contracts and updates them alongside implementation changes. Consumers depend on the published contract and keep their own application logic in their component directory.

Use `packages/shared` for code used by multiple components. Use lowercase kebab-case for shared package names and name them after what they provide. Keep domain rules and data access with the owning service.

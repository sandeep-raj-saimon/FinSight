# ADR-009 — Canonical accounts, ledger ownership and entry identity

**Status:** Proposed

## Context

The MVP must accept a bank statement and a credit card statement. Card purchases, repayments and internal transfers can produce related entries in different accounts, and separate purchases can have identical amounts.

## Proposal

- Keep canonical entries and correction history in the Transaction domain. Account domains own their statement records and bank- or card-specific attributes.
- Introduce a tenant-scoped common account reference in M2.1. The credit-card slice can ship before bank processing. Model optional payment instruments through references and preserve unknown methods.
- Keep method, purpose and direction independent. Define asset and liability direction separately. Use masked identifiers for account association and preserve source row or page, artifact version and import provenance.
- Deduplicate repeated imports within an account. Distinct legitimate entries remain in the ledger. The M3 reconciliation boundary owns auditable links and decisions rather than updating the source entries.

## Alternatives and trade-offs

Separate bank and credit card ledgers isolate account-specific logic but duplicate provenance, correction and search behaviour. A shared ledger requires explicit account semantics and stable ownership boundaries. A single merged entry for transfers would discard source evidence and blur account balances.

## Decisions pending review

Determine the common identity owner and masked matching rules, reference and schema constraints, stable and fallback deduplication keys, ambiguous overlaps, link cardinality and duplicate-settlement constraints. Coordinate acceptance, retries and event ownership with ADR-010. Define reconciliation thresholds, refunds and cashflow rules with ADR-012.

## Verification

Use synthetic bank/card statements to test tenant boundaries, retries, overlapping periods, identical legitimate purchases, audited corrections, unmatch and prevention of duplicate settlement. Verify cross-owner permissions through the authorized application interfaces.

Tracked in [#2](https://github.com/sandeep-raj-saimon/FinSight/issues/2) and [#45](https://github.com/sandeep-raj-saimon/FinSight/issues/45).

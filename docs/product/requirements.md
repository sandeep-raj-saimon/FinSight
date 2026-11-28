# FinSight product requirements

The first public MVP supports one bank statement format and one credit card statement format. Format and institution selection remain open. FinSight gives users a way to verify their financial records, understand their spending and cashflow, and inspect the evidence behind financial answers.

| Capability | User outcome | Acceptance |
|---|---|---|
| Account access | Register, sign in and sign out of a personal workspace | Protected data and actions enforce tenant authorization |
| Statement management | Upload, list, preview or download, and delete both statement types | Show progress and actionable errors. Enforce authorization for original documents |
| Processing and correction | Track jobs, resolve fields needing review and inspect accepted entries | Review includes source locations. Repeated imports and retries do not create duplicate entries. Audit data preserves original values |
| Accounts and transactions | See bank accounts, available balances, card balances and due dates. Search by date, account, category and payment method | Show masked identifiers and independent direction, method and purpose. Keep unknown methods visible. Distinguish accepted records from proposals |
| Reconciliation | Review ambiguous internal transfers and card repayments | Show both entries and evidence, allow confirm, reject and unmatch, preserve both entries and audit decisions |
| Unified dashboard | See spending, income, cashflow, breakdowns and card obligations for a selected window | Distinguish metric scopes, disclose gaps, exclude identified repayments and confirmed internal transfers from spending, and reconcile to accepted records |
| AI assistant | Ask cross-account questions and inspect sources | Use governed deterministic queries for numbers, source citations for claims, explicit coverage and abstention when evidence is insufficient |

Debit card, UPI, transfers, salary, withdrawals, direct debits, refunds and card repayments are shown where the source identifies them. ATM withdrawals are bank outflows. Actual cash spending may be unobserved. Refund timing and aggregation rules require a decision before implementation. Partial statements do not support claims about complete income, savings or current liabilities.

Loans, EMIs, prepayment simulations and automated Gmail, SMS or Account Aggregator integrations follow the MVP. FinSight does not initiate payments or transfers.

See the [SDR](../architecture/system-design.md), [product roadmap](roadmap.md) and [web application design](web-design.md).

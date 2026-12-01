import { demoTransactionCategories } from "./transactions.ts";
import type {
  BankStatement,
  DemoBankAccount,
  DemoBankReviewEvidence,
  DemoBankReviewInput,
  DemoBankReviewReceipt,
  DemoBankStatement,
  DemoOverview,
  Transaction,
} from "./types.ts";

type PendingStatement = Extract<DemoBankStatement, { status: "needs-review" | "processing" }> & {
  accountId: string;
};

export interface AcceptedBankReview {
  receipt: DemoBankReviewReceipt;
  statement: BankStatement;
  transaction: Transaction;
  evidence: DemoBankReviewEvidence;
}

// Synthetic review example from the bank accounts walkthrough in docs/product/prototype.html.
const pendingStatements: PendingStatement[] = [
  {
    id: "demo-bank-current-2026-09",
    accountId: "demo-bank-current",
    name: "September 2026 current account",
    periodStart: "2026-09-01",
    periodEnd: "2026-09-30",
    status: "needs-review",
    candidate: {
      name: "Copper Table",
      date: "2026-09-19",
      method: "upi",
      purpose: "expense",
      direction: "outflow",
      page: 2,
      row: 1,
      proposedAmountMinor: 85_000,
      sourceAmountMinor: 58_000,
      category: "dining",
    },
  },
  {
    id: "demo-bank-savings-2026-11",
    accountId: "demo-bank-savings",
    name: "November 2026 savings account",
    periodStart: "2026-11-01",
    periodEnd: "2026-11-30",
    status: "processing",
  },
];

const monthAndYear = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function readBankWorkspace(overview: DemoOverview): DemoBankAccount[] {
  return overview.bankAccounts.map(({ id, name, kind, maskedNumber, currency, statements }) => {
    const accepted: DemoBankStatement[] = statements.map((statement) => ({
      ...statement,
      name: pendingStatements.find(({ id }) => id === statement.id)?.name ??
        `${monthAndYear.format(new Date(statement.periodEnd))} ${kind} account`,
      status: "accepted",
      records: overview.transactions.filter(({ source }) => source.kind === "statement" && source.statementId === statement.id),
    }));
    const pending = pendingStatements
      .filter((statement) => statement.accountId === id && !statements.some(({ id }) => id === statement.id))
      .map(({ accountId: _, ...statement }) => statement);
    return {
      id, name, kind, maskedNumber, currency,
      statements: [...accepted, ...pending].sort((first, second) => second.periodEnd.localeCompare(first.periodEnd)),
    };
  });
}

const messages = {
  NOT_FOUND: "This sample bank statement is unavailable.",
  NOT_REVIEWABLE: "This statement does not have an extracted entry ready for review.",
  INVALID_AMOUNT: "Enter a positive INR amount with up to two decimal places.",
  INVALID_CATEGORY: "Select a supported sample purchase category.",
  SOURCE_MISMATCH: "Enter the amount shown in the sample source excerpt.",
  ALREADY_REVIEWED: "This sample statement was already reviewed. Open the accepted entry to view its details.",
};

export class DemoBankReviewError extends Error {
  readonly code: keyof typeof messages;

  constructor(code: keyof typeof messages) {
    super(messages[code]);
    this.code = code;
    this.name = "DemoBankReviewError";
  }
}

export function acceptBankReview(
  overview: DemoOverview,
  statementId: string,
  input: DemoBankReviewInput,
  prior?: AcceptedBankReview,
): AcceptedBankReview {
  const pending = pendingStatements.find(({ id }) => id === statementId);
  const account = overview.bankAccounts.find(({ id }) => id === pending?.accountId);
  if (!pending || !account) throw new DemoBankReviewError("NOT_FOUND");
  if (pending.status !== "needs-review") throw new DemoBankReviewError("NOT_REVIEWABLE");
  const { amountMinor, category } = input;
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new DemoBankReviewError("INVALID_AMOUNT");
  if (!demoTransactionCategories.some((allowed) => allowed === category)) {
    throw new DemoBankReviewError("INVALID_CATEGORY");
  }
  if (prior) {
    if (amountMinor === prior.transaction.amountMinor && category === prior.evidence.acceptedCategory) return prior;
    throw new DemoBankReviewError("ALREADY_REVIEWED");
  }

  const { candidate, periodStart, periodEnd } = pending;
  if (amountMinor !== candidate.sourceAmountMinor) throw new DemoBankReviewError("SOURCE_MISMATCH");
  const transactionId = `${statementId}-reviewed-entry`;
  const transaction: Transaction = {
    id: transactionId,
    accountId: account.id,
    amountMinor,
    category: category === "uncategorized" ? undefined : category,
    currency: account.currency,
    name: candidate.name,
    date: candidate.date,
    direction: candidate.direction,
    method: candidate.method,
    purpose: candidate.purpose,
    source: { kind: "statement", statementId, page: candidate.page, row: candidate.row },
  };

  return {
    receipt: { statementId, accountId: account.id, transactionId, month: candidate.date.slice(0, 7) },
    statement: { id: statementId, periodStart, periodEnd },
    transaction,
    evidence: {
      proposedAmountMinor: candidate.proposedAmountMinor,
      sourceAmountMinor: candidate.sourceAmountMinor,
      proposedCategory: candidate.category,
      acceptedCategory: category,
    },
  };
}

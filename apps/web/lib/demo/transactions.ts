import type {
  DashboardCategory,
  DemoCategoryRevision,
  DemoOverview,
  DemoTransactionDetail,
  DemoTransactionPage,
  TransactionFilters,
} from "./types.ts";
import { reportingMonths, validateReportingMonth } from "./workspace-summary.ts";

export const demoTransactionCategories = ["shopping", "dining", "groceries", "uncategorized"] as const satisfies readonly DashboardCategory[];
const pageSize = 6;

const messages = {
  NOT_FOUND: "The sample transaction is unavailable.",
  CATEGORY_NOT_EDITABLE: "Only sample purchases can be recategorized.",
  INVALID_CATEGORY: "Select a supported sample purchase category.",
};

export class DemoTransactionError extends Error {
  readonly code: keyof typeof messages;

  constructor(code: keyof typeof messages) {
    super(messages[code]);
    this.code = code;
    this.name = "DemoTransactionError";
  }
}

function accountChoices(overview: DemoOverview): DemoTransactionPage["accounts"] {
  return [
    ...overview.bankAccounts.map(({ id, name, maskedNumber }) => ({ id, name, maskedNumber, kind: "bank" as const })),
    ...overview.creditCards.map(({ id, name, maskedNumber }) => ({ id, name, maskedNumber, kind: "card" as const })),
  ];
}

export function queryTransactions(overview: DemoOverview, filters: TransactionFilters): DemoTransactionPage {
  const { search, month, accountId, method, category, purpose, page = 1 } = filters;
  validateReportingMonth(month);
  if (!Number.isSafeInteger(page) || page < 1) throw new RangeError("Transaction page must be a positive integer.");

  const query = search?.trim().toLowerCase();
  const records = overview.transactions.filter((transaction) => (
    (!query || transaction.name.toLowerCase().includes(query)) &&
    (!month || transaction.date.slice(0, 7) === month) &&
    (!accountId || transaction.accountId === accountId) &&
    (!method || transaction.method === method) &&
    (!purpose || transaction.purpose === purpose) &&
    (!category || (transaction.purpose === "expense" && (transaction.category ?? "uncategorized") === category))
  )).sort((first, second) => second.date.localeCompare(first.date) || first.id.localeCompare(second.id));
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * pageSize;

  return {
    records: records.slice(offset, offset + pageSize),
    total: records.length,
    page: currentPage,
    pageCount,
    workspaceEmpty: overview.transactions.length === 0,
    months: reportingMonths(overview),
    accounts: accountChoices(overview),
    methods: [...new Set(overview.transactions.map(({ method }) => method))].sort(),
    categories: [...demoTransactionCategories],
    purposes: [...new Set(overview.transactions.map(({ purpose }) => purpose))].sort(),
  };
}

export function readTransactionDetail(
  overview: DemoOverview,
  id: string,
  revisions: DemoCategoryRevision[],
): DemoTransactionDetail {
  const transaction = overview.transactions.find((record) => record.id === id);
  const account = accountChoices(overview).find(({ id: accountId }) => transaction?.accountId === accountId);
  if (!transaction || !account) throw new DemoTransactionError("NOT_FOUND");

  const { source } = transaction;
  const sourceAccount = [...overview.bankAccounts, ...overview.creditCards].find(({ id }) => id === account.id);
  const statement = source.kind === "statement" ? sourceAccount?.statements.find(({ id }) => id === source.statementId) : undefined;
  return {
    transaction,
    account,
    statement: statement && { id: statement.id, periodStart: statement.periodStart, periodEnd: statement.periodEnd },
    revisions,
  };
}

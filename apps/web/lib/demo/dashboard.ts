import type { DashboardCategory, DashboardFilters, DemoDashboard, DemoOverview, StatementPeriod, Transaction } from "./types.ts";
import { defaultReportingMonth, reportingMonths, summarizeMonth } from "./workspace-summary.ts";

const day = 24 * 60 * 60 * 1000;

function monthBounds(month: string) {
  const firstDay = new Date(month + "-01T00:00:00Z");
  const start = firstDay.getTime();
  const end = firstDay.setUTCMonth(firstDay.getUTCMonth() + 1, 0);
  return { start, end };
}

function statementCoverage(
  accountId: string,
  statements: StatementPeriod[],
  bounds: ReturnType<typeof monthBounds> | undefined,
): DemoDashboard["coverage"][number] {
  if (!bounds) return { accountId, statements: [], status: "missing" };
  const { start, end } = bounds;
  const overlapping = statements
    .map(({ id, periodStart, periodEnd }) => ({ id, periodStart, periodEnd }))
    .filter(({ periodStart, periodEnd }) => Date.parse(periodStart) <= end && Date.parse(periodEnd) >= start)
    .sort((first, second) => first.periodStart.localeCompare(second.periodStart));

  if (!overlapping.length) return { accountId, statements: [], status: "missing" };

  // Advance to the first uncovered day. Adjacent or overlapping statements cover one continuous span.
  let nextUncovered = start;
  for (const { periodStart, periodEnd } of overlapping) {
    if (Date.parse(periodStart) > nextUncovered) break;
    nextUncovered = Math.max(nextUncovered, Date.parse(periodEnd) + day);
  }

  return { accountId, statements: overlapping, status: nextUncovered > end ? "covered" : "partial" };
}

function categoryOf({ category }: Transaction): DashboardCategory {
  return category ?? "uncategorized";
}

function spendingBy<Key>(purchases: Transaction[], keyOf: (transaction: Transaction) => Key) {
  const groups = new Map<Key, number>();
  for (const purchase of purchases) {
    const key = keyOf(purchase);
    groups.set(key, (groups.get(key) ?? 0) + purchase.amountMinor);
  }
  return groups;
}

// Demo-only rules follow the synthetic workspace. Bank movements are shown as recorded;
// reconciliation decisions and production aggregate rules belong to the backend.
export function buildDashboard(overview: DemoOverview, filters: DashboardFilters = {}): DemoDashboard {
  const { accountId, method, category } = filters;
  const months = reportingMonths(overview);
  const month = filters.month ?? defaultReportingMonth(overview);
  if (filters.month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month)) {
    throw new RangeError("Reporting month must be YYYY-MM.");
  }

  const accounts = [
    ...overview.bankAccounts.map(({ id, name, maskedNumber }) => ({ id, name, maskedNumber, kind: "bank" as const })),
    ...overview.creditCards.map(({ id, name, maskedNumber }) => ({ id, name, maskedNumber, kind: "card" as const })),
  ];
  const allTransactions = overview.transactions;
  const categories = [...new Set(allTransactions.filter(({ purpose }) => purpose === "expense").map(categoryOf))].sort();
  const methods = [...new Set(allTransactions.map((record) => record.method))].sort();
  const transactions = allTransactions.filter((record) => (
    (!accountId || record.accountId === accountId) &&
    (!method || record.method === method) &&
    (!category || (record.purpose === "expense" && categoryOf(record) === category))
  ));
  const scoped = { ...overview, transactions };
  const { records, purchases, spending, income, incomeCount, bankRecordCount, inflows, outflows } = summarizeMonth(scoped, month);
  const byCategory = spendingBy(purchases, categoryOf);
  const byMethod = spendingBy(purchases, (record) => record.method);
  const byAccount = spendingBy(purchases, (record) => record.accountId);
  const bounds = month ? monthBounds(month) : undefined;
  const coverage = [...overview.bankAccounts, ...overview.creditCards]
    .filter(({ id }) => !accountId || accountId === id)
    .map(({ id, statements }) => statementCoverage(id, statements, bounds));
  const obligations = overview.creditCards
    .filter(({ id }) => !accountId || accountId === id)
    .flatMap(({ id, statements }) => statements
      .filter(({ periodEnd, statementBalanceMinor }) => periodEnd.slice(0, 7) === month && statementBalanceMinor > 0)
      .map((statement) => ({ accountId: id, statement })));

  return {
    month,
    months,
    accounts,
    methods,
    categories,
    metrics: { spending, income, incomeCount, purchaseCount: purchases.length, bankRecordCount, inflows, outflows },
    trend: months.map((period) => ({ month: period, spending: summarizeMonth(scoped, period).spending })),
    byCategory: categories.map((key) => ({ category: key, amountMinor: byCategory.get(key) ?? 0 })),
    byMethod: [...byMethod].map(([key, amountMinor]) => ({ method: key, amountMinor })),
    byAccount: [...byAccount].map(([key, amountMinor]) => ({ accountId: key, amountMinor })),
    coverage,
    unresolved: {
      purpose: records.filter(({ purpose }) => purpose === "unknown").length,
      method: records.filter((record) => record.method === "unknown").length,
      category: purchases.filter((record) => !record.category).length,
    },
    obligations,
    records,
    loans: overview.loans,
    currency: "INR",
  };
}

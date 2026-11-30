import type { DemoOverview } from "./api.ts";

export function reportingMonths(overview: DemoOverview): string[] {
  const statements = [...overview.bankAccounts, ...overview.creditCards].flatMap(({ statements }) =>
    statements.map(({ periodEnd }) => periodEnd));
  const dates = [...overview.transactions.map(({ date }) => date), ...statements];
  return [...new Set(dates.map((date) => date.slice(0, 7)))].sort();
}

export function defaultReportingMonth(overview: DemoOverview): string {
  const reported = overview.bankAccounts.flatMap(({ statements }) => statements.map(({ periodEnd }) => periodEnd));
  return (reported.sort().at(-1) ?? reportingMonths(overview).at(-1) ?? "").slice(0, 7);
}

export function summarizeMonth(overview: DemoOverview, month: string) {
  const records = overview.transactions.filter(({ date }) => date.slice(0, 7) === month)
    .sort((first, second) => second.date.localeCompare(first.date));
  const bankIds = new Set(overview.bankAccounts.map(({ id }) => id));
  const bankRecords = records.filter(({ accountId }) => bankIds.has(accountId));
  const purchases = records.filter(({ purpose }) => purpose === "expense");
  const income = bankRecords.filter(({ purpose, direction }) => purpose === "income" && direction === "inflow");
  const inflows = bankRecords.filter(({ direction }) => direction === "inflow");
  const outflows = bankRecords.filter(({ direction }) => direction === "outflow");
  const sum = (rows: typeof records) => rows.reduce((total, { amountMinor }) => total + amountMinor, 0);

  return {
    records,
    purchases,
    spending: sum(purchases),
    income: sum(income),
    incomeCount: income.length,
    bankRecordCount: bankRecords.length,
    inflows: sum(inflows),
    outflows: sum(outflows),
  };
}

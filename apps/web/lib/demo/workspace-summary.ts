import type { DemoOverview, StatementPeriod } from "./types.ts";

export function validateReportingMonth(month?: string): void {
  if (month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new RangeError("Reporting month must be YYYY-MM.");
  }
}

export function reportingMonths(overview: DemoOverview): string[] {
  const months = new Set(overview.transactions.map(({ date }) => date.slice(0, 7)));
  const statements = [...overview.bankAccounts, ...overview.creditCards].flatMap<StatementPeriod>(({ statements }) => statements);
  for (const { periodStart, periodEnd } of statements) {
    const firstOfMonth = new Date(periodStart.slice(0, 7) + "-01T00:00:00Z");
    const end = Date.parse(periodEnd);
    while (firstOfMonth.getTime() <= end) {
      months.add(firstOfMonth.toISOString().slice(0, 7));
      firstOfMonth.setUTCMonth(firstOfMonth.getUTCMonth() + 1);
    }
  }
  return [...months].sort();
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

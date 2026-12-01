import assert from "node:assert/strict";
import test from "node:test";
import { createDemoApi, DemoApiError, type DemoOverview, type Transaction } from "./api.ts";
import { buildDashboard } from "./dashboard.ts";

const api = createDemoApi({ scenario: "success", latencyMs: 0 });

test("October dashboard reconciles the mock spending breakdowns and recorded cashflow", async () => {
  const dashboard = await api.getDashboard();
  assert.equal(dashboard.month, "2026-10");
  assert.equal(dashboard.currency, "INR");
  assert.deepEqual(dashboard.metrics, {
    spending: 800_000,
    income: 15_000_000,
    incomeCount: 1,
    purchaseCount: 3,
    bankRecordCount: 8,
    inflows: 15_500_000,
    outflows: 1_460_000,
  });
  assert.deepEqual(dashboard.unresolved, { purpose: 3, method: 1, category: 0 });
  for (const groups of [dashboard.byCategory, dashboard.byMethod, dashboard.byAccount]) {
    assert.equal(groups.reduce((total, { amountMinor }) => total + amountMinor, 0), dashboard.metrics.spending);
  }
  assert.deepEqual(Object.fromEntries(dashboard.byMethod.map(({ method, amountMinor }) => [method, amountMinor])), {
    "credit-card": 500_000, "debit-card": 200_000, upi: 100_000,
  });
  assert.deepEqual(dashboard.trend, [
    { month: "2026-09", spending: 2_670_000 },
    { month: "2026-10", spending: 800_000 },
    { month: "2026-11", spending: 240_000 },
  ]);
  assert.deepEqual(dashboard.coverage.map(({ status }) => status), ["covered", "covered", "covered", "partial"]);
  assert.deepEqual(dashboard.loans, await api.listLoans());
});

test("dashboard applies account, payment and category filters to recorded entries and trend", async () => {
  const bank = await api.getDashboard({ accountId: "demo-bank-current", method: "upi", category: "dining" });
  assert.equal(bank.metrics.spending, 100_000);
  assert.equal(bank.metrics.outflows, 100_000);
  assert.equal(bank.metrics.purchaseCount, 1);
  assert.ok(bank.records.every(({ method, purpose }) => method === "upi" && purpose === "expense"));
  assert.deepEqual(bank.trend.map(({ spending }) => spending), [0, 100_000, 0]);
  assert.deepEqual(bank.byAccount, [{ accountId: "demo-bank-current", amountMinor: 100_000 }]);
  assert.equal(bank.coverage.length, 1);
  assert.equal(bank.coverage[0].status, "covered");
  assert.equal(bank.obligations.length, 0);

  const card = await api.getDashboard({ accountId: "demo-card-everyday", category: "shopping" });
  assert.equal(card.metrics.spending, 500_000);
  assert.equal(card.metrics.bankRecordCount, 0);
  assert.equal(card.metrics.income, 0);
  assert.equal(card.obligations[0].statement.statementBalanceMinor, 500_000);

  const noMatches = await api.getDashboard({ accountId: "demo-card-everyday", method: "upi" });
  assert.deepEqual(noMatches.records, []);
  assert.equal(noMatches.metrics.spending, 0);
  assert.deepEqual(noMatches.coverage, card.coverage);
  assert.deepEqual(noMatches.obligations, card.obligations);
  assert.deepEqual(noMatches.methods, bank.methods);
  assert.deepEqual(noMatches.categories, bank.categories);
  assert.deepEqual(noMatches.accounts, bank.accounts);
});

test("unresolved purposes, methods and spending categories remain identifiable", async () => {
  const unknown = await api.getDashboard({ method: "unknown" });
  assert.equal(unknown.metrics.spending, 0);
  assert.equal(unknown.metrics.outflows, 60_000);
  assert.deepEqual(unknown.unresolved, { purpose: 1, method: 1, category: 0 });

  const uncategorized = await api.getDashboard({ month: "2026-11", category: "uncategorized" });
  assert.equal(uncategorized.metrics.spending, 240_000);
  assert.deepEqual(uncategorized.unresolved, { purpose: 0, method: 0, category: 1 });
  assert.deepEqual(uncategorized.coverage.map(({ status }) => status), ["missing", "missing", "missing", "missing"]);
});

test("coverage reflects calendar-month statement overlap and combines contiguous periods only", () => {
  const bankAccount = (id: string, periods: [string, string][]): DemoOverview["bankAccounts"][number] => ({
    id,
    name: "Synthetic test bank",
    kind: "current",
    maskedNumber: "•••• 0000",
    currency: "INR",
    balanceMinor: 0,
    balanceAsOf: periods[0]?.[1] ?? "2028-02-01",
    statements: periods.map(([periodStart, periodEnd], index) => ({
      id: `${id}-${index}`, periodStart, periodEnd, openingBalanceMinor: 0, closingBalanceMinor: 0,
    })),
  });
  const businessDay = (date: string): Transaction => ({
    id: `demo-tx-${date}`, accountId: "demo-covered", name: "Synthetic test purchase", date, amountMinor: 100,
    currency: "INR", direction: "outflow", method: "debit-card", purpose: "expense",
    source: { kind: "account-activity", reference: date },
  });
  const overview = {
    bankAccounts: [
      bankAccount("demo-covered", [["2028-02-16", "2028-03-02"], ["2028-01-15", "2028-02-15"]]),
      bankAccount("demo-partial", [["2028-02-01", "2028-02-14"], ["2028-02-16", "2028-02-29"]]),
      bankAccount("demo-missing", [["2028-01-01", "2028-01-31"], ["2028-03-01", "2028-03-31"]]),
    ],
    creditCards: [],
    loans: [],
    transactions: ["2028-01-31", "2028-02-01", "2028-02-29", "2028-03-01"].map(businessDay),
  };
  const dashboard = buildDashboard(overview, { month: "2028-02" });
  assert.deepEqual(dashboard.records.map(({ date }) => date), ["2028-02-29", "2028-02-01"]);
  assert.equal(dashboard.metrics.spending, 200);
  assert.deepEqual(dashboard.coverage.map(({ status }) => status), ["covered", "partial", "missing"]);
  assert.deepEqual(dashboard.coverage[0].statements.map(({ id }) => id), ["demo-covered-1", "demo-covered-0"]);
  assert.deepEqual(dashboard.coverage[2].statements, []);
});

test("dashboard returns pending, shaped empty and typed unavailable responses", async () => {
  let settled = false;
  const pending = createDemoApi({ scenario: "empty", latencyMs: 0 }).getDashboard().then((dashboard) => {
    settled = true;
    return dashboard;
  });
  await Promise.resolve();
  assert.equal(settled, false);

  const empty = await pending;
  assert.equal(empty.month, "");
  assert.equal(empty.metrics.spending, 0);
  for (const key of ["accounts", "months", "records", "loans", "trend", "coverage", "obligations"] as const) {
    assert.deepEqual(empty[key], []);
  }
  await assert.rejects(
    createDemoApi({ scenario: "error", latencyMs: 0 }).getDashboard(),
    (error) => error instanceof DemoApiError && error.code === "DEMO_UNAVAILABLE",
  );
});

test("dashboard snapshots filters when the request starts and validates the calendar month", async () => {
  const filters = { month: "2026-10" };
  const dashboard = api.getDashboard(filters);
  filters.month = "2026-09";
  assert.equal((await dashboard).month, "2026-10");
  await assert.rejects(api.getDashboard({ month: "2026-00" }), RangeError);
  await assert.rejects(api.getDashboard({ month: "2026-02-01" }), RangeError);
});

test("a month spanned by a statement is selectable even with no activity or statement close", async () => {
  const overview = await api.getOverview();
  const account = overview.bankAccounts[0];
  account.statements[0].periodStart = "2026-08-20";
  account.statements[0].periodEnd = "2026-10-05";
  const dashboard = buildDashboard(overview, { month: "2026-08", accountId: account.id });
  assert.ok(dashboard.months.includes("2026-08"));
  assert.deepEqual(dashboard.trend[0], { month: "2026-08", spending: 0 });
  assert.equal(dashboard.records.length, 0);
  assert.equal(dashboard.coverage[0].status, "partial");
});

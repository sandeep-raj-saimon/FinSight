import assert from "node:assert/strict";
import test from "node:test";
import {
  createDemoApi,
  createDemoWorkspace,
  DemoApiError,
  DemoTransactionError,
  type DashboardCategory,
} from "./api.ts";

const api = createDemoApi({ scenario: "success", latencyMs: 0 });

test("ledger filters before pagination with case-insensitive merchant search and stable sorting", async () => {
  const query = { month: "2026-10" };
  const first = await api.getTransactionPage(query);
  const last = await api.getTransactionPage({ ...query, page: 2 });
  assert.equal(first.pageCount, 2);
  assert.equal(first.records.length, 6);
  assert.equal(first.total, first.records.length + last.records.length);
  const combined = [...first.records, ...last.records];
  assert.equal(new Set(combined.map(({ id }) => id)).size, first.total);
  assert.deepEqual(combined, [...combined].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)));
  assert.deepEqual(await api.getTransactionPage({ ...query, page: 50 }), last);

  const dining = await api.getTransactionPage({
    ...query, page: 2, search: " COPPER ", accountId: "demo-bank-current",
    method: "upi", purpose: "expense", category: "dining",
  });
  assert.equal(dining.page, 1);
  assert.deepEqual(dining.records.map(({ id }) => id), ["demo-tx-dining"]);
  assert.deepEqual(dining.methods, first.methods);
  const empty = await api.getTransactionPage({ ...query, category: "dining", method: "credit-card" });
  assert.equal(empty.total, 0);
  assert.equal(empty.workspaceEmpty, false);
  await assert.rejects(api.getTransactionPage({ page: 0 }), RangeError);
  await assert.rejects(api.getTransactionPage({ month: "2026-14" }), RangeError);
});

test("record details resolve statement periods and distinguish account-activity references", async () => {
  const dining = await api.getTransactionDetail("demo-tx-dining");
  assert.equal(dining.account.id, dining.transaction.accountId);
  assert.equal(dining.transaction.source.kind, "statement");
  if (dining.transaction.source.kind === "statement") {
    assert.equal(dining.statement?.id, dining.transaction.source.statementId);
    assert.ok(dining.transaction.source.page > 0 && dining.transaction.source.row > 0);
  }
  assert.deepEqual([dining.statement?.periodStart, dining.statement?.periodEnd], ["2026-10-01", "2026-10-31"]);

  const travel = await api.getTransactionDetail("demo-tx-travel-purchase");
  assert.equal(travel.transaction.source.kind, "account-activity");
  assert.equal(travel.statement, undefined);
  await assert.rejects(api.getTransactionDetail("missing"), { name: "DemoTransactionError", code: "NOT_FOUND" });
});

test("local category corrections update reads and dashboard breakdowns without changing source or other workspaces", async () => {
  const workspace = createDemoWorkspace();
  const scopedApi = workspace({ scenario: "success", latencyMs: 0 });
  const original = await scopedApi.getTransactionDetail("demo-tx-dining");
  const corrected = await scopedApi.updateTransactionCategory(original.transaction.id, "shopping");
  assert.equal(corrected.transaction.category, "shopping");
  assert.deepEqual(corrected.transaction.source, original.transaction.source);
  assert.equal(corrected.transaction.amountMinor, original.transaction.amountMinor);
  assert.deepEqual(corrected.revisions, [{ from: "dining", to: "shopping" }]);
  assert.deepEqual((await scopedApi.updateTransactionCategory(original.transaction.id, "shopping")).revisions, corrected.revisions);

  const restored = workspace({ scenario: "success", latencyMs: 0 });
  const dashboard = await restored.getDashboard({ month: "2026-10", category: "shopping" });
  assert.equal(dashboard.metrics.spending, 600_000);
  assert.equal((await restored.getTransactionPage({ month: "2026-10", category: "dining" })).total, 0);
  const cleared = await restored.updateTransactionCategory(original.transaction.id, "uncategorized");
  assert.equal(cleared.transaction.category, undefined);
  assert.deepEqual(cleared.revisions, [{ from: "dining", to: "shopping" }, { from: "shopping", to: "uncategorized" }]);
  cleared.revisions.length = 0;
  assert.equal((await restored.getTransactionDetail(original.transaction.id)).revisions.length, 2);

  const independent = (await api.getTransactionDetail(original.transaction.id));
  assert.equal(independent.transaction.category, "dining");
  assert.deepEqual(independent.revisions, []);
});

test("empty and failed reads and invalid corrections preserve the workspace", async () => {
  const workspace = createDemoWorkspace();
  const failing = workspace({ scenario: "error", latencyMs: 0 });
  const blank = workspace({ scenario: "empty", latencyMs: 0 });
  const ready = workspace({ scenario: "success", latencyMs: 0 });
  assert.deepEqual((await blank.getTransactionPage()).records, []);
  assert.equal((await blank.getTransactionPage()).workspaceEmpty, true);
  await assert.rejects(failing.getTransactionPage(), DemoApiError);
  await assert.rejects(failing.getTransactionDetail("demo-tx-dining"), DemoApiError);
  await assert.rejects(failing.updateTransactionCategory("demo-tx-dining", "shopping"), DemoApiError);
  await assert.rejects(blank.updateTransactionCategory("demo-tx-dining", "shopping"), { code: "NOT_FOUND" });
  await assert.rejects(ready.updateTransactionCategory("demo-tx-salary", "shopping"), {
    name: "DemoTransactionError", code: "CATEGORY_NOT_EDITABLE",
  });
  await assert.rejects(ready.updateTransactionCategory("demo-tx-dining", "other" as DashboardCategory), DemoTransactionError);
  assert.equal((await ready.getTransactionDetail("demo-tx-dining")).transaction.category, "dining");
});

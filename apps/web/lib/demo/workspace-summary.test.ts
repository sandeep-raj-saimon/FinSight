import assert from "node:assert/strict";
import test from "node:test";
import { createDemoApi } from "./api.ts";
import { defaultReportingMonth, reportingMonths, summarizeMonth } from "./workspace-summary.ts";

test("the workspace opens on the latest bank statement month and reports recorded flows", async () => {
  const data = await createDemoApi({ scenario: "success", latencyMs: 0 }).getOverview();
  const month = defaultReportingMonth(data);
  assert.equal(month, "2026-10");
  assert.deepEqual(reportingMonths(data), ["2026-09", "2026-10", "2026-11"]);

  const summary = summarizeMonth(data, month);
  assert.equal(summary.spending, 800_000);
  assert.equal(summary.purchases.length, 3);
  assert.equal(summary.income, 15_000_000);
  assert.equal(summary.inflows, 15_500_000);
  assert.equal(summary.outflows, 1_460_000);
  assert.ok(summary.records.some(({ purpose }) => purpose === "liability-repayment"));
});

test("missing months have no recorded spending or cashflow", async () => {
  const data = await createDemoApi({ scenario: "success", latencyMs: 0 }).getOverview();
  const summary = summarizeMonth(data, "2027-01");
  assert.deepEqual(summary, {
    records: [], purchases: [], spending: 0, income: 0, incomeCount: 0,
    bankRecordCount: 0, inflows: 0, outflows: 0,
  });
});

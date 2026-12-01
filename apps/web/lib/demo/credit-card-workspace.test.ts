import assert from "node:assert/strict";
import test from "node:test";
import { createDemoApi, createDemoWorkspace, DemoApiError, type Transaction } from "./api.ts";
import { readCreditCardWorkspace } from "./credit-card-workspace.ts";

const api = createDemoApi({ scenario: "success", latencyMs: 0 });

test("card workspace separates each as-issued cycle from outstanding and later activity", async () => {
  const [everyday, travel] = await api.getCreditCardWorkspace();
  assert.equal(everyday.maskedNumber, "•••• 4821");
  assert.equal(everyday.outstandingAsOf, "2026-11-08");
  assert.equal(everyday.currentOutstandingMinor, 500_000);
  assert.deepEqual(everyday.statements.map(({ periodEnd }) => periodEnd), ["2026-10-31", "2026-09-30"]);

  const [october, september] = everyday.statements;
  assert.equal(october.openingBalanceMinor, 2_670_000);
  assert.equal(october.statementBalanceMinor, 500_000);
  assert.equal(october.minimumDueMinor, 25_000);
  assert.equal(october.dueDate, "2026-11-20");
  assert.equal(october.activity.spendingMinor, 500_000);
  assert.equal(october.activity.paymentsMinor, 2_670_000);
  assert.ok(october.activity.records.every(({ accountId, source }) =>
    accountId === everyday.id && source.kind === "statement" && source.statementId === october.id));
  assert.equal(october.openingBalanceMinor + october.activity.spendingMinor - october.activity.paymentsMinor,
    october.statementBalanceMinor);
  assert.equal(september.activity.spendingMinor, 2_670_000);
  assert.equal(september.activity.paymentsMinor, 0);
  assert.deepEqual(everyday.sinceLatestStatement.records, []);

  assert.equal(travel.maskedNumber, "•••• 7625");
  assert.equal(travel.statements[0].statementBalanceMinor, 0);
  assert.equal(travel.statements[0].minimumDueMinor, 0);
  assert.deepEqual(travel.statements[0].activity.records, []);
  assert.equal(travel.currentOutstandingMinor, 240_000);
  assert.equal(travel.sinceLatestStatement.spendingMinor, travel.currentOutstandingMinor);
  assert.equal(travel.sinceLatestStatement.paymentsMinor, 0);
  assert.deepEqual(travel.sinceLatestStatement.records.map(({ id }) => id), ["demo-tx-travel-purchase"]);
});

test("recorded payments require a card-side repayment sign and activity respects the snapshot date", async () => {
  const overview = await api.getOverview();
  const base = overview.transactions.find(({ id }) => id === "demo-tx-travel-purchase");
  assert.ok(base);
  const credit: Transaction = {
    ...base, id: "demo-unclassified-card-credit", direction: "liability-decrease", purpose: "unknown", amountMinor: 100,
  };
  const payment: Transaction = { ...credit, id: "demo-card-repayment", purpose: "liability-repayment", amountMinor: 50 };
  overview.transactions.push(credit, payment, { ...payment, id: "future-card-repayment", date: "2026-11-09" });
  const travelCard = overview.creditCards[1];
  const updated = readCreditCardWorkspace(overview)[1];
  assert.equal(updated.sinceLatestStatement.paymentsMinor, 50);
  assert.deepEqual(updated.sinceLatestStatement.records.map(({ id }) => id), [
    "demo-card-repayment", "demo-tx-travel-purchase", "demo-unclassified-card-credit",
  ]);

  travelCard.statements = [];
  const noStatements = readCreditCardWorkspace(overview)[1];
  assert.deepEqual(noStatements.statements, []);
  assert.equal(noStatements.sinceLatestStatement.spendingMinor, 240_000);
  assert.equal(noStatements.sinceLatestStatement.paymentsMinor, 50);
});

test("card activity shows current demo category and preserves independent workspaces and typed recovery", async () => {
  const workspace = createDemoWorkspace();
  const local = workspace({ scenario: "success", latencyMs: 0 });
  await local.updateTransactionCategory("demo-tx-shopping", "groceries");
  const changed = (await local.getCreditCardWorkspace())[0].statements[0].activity.records;
  assert.equal(changed.find(({ id }) => id === "demo-tx-shopping")?.category, "groceries");
  const independent = (await api.getCreditCardWorkspace())[0].statements[0].activity.records;
  assert.equal(independent.find(({ id }) => id === "demo-tx-shopping")?.category, "shopping");
  assert.deepEqual(await workspace({ scenario: "empty", latencyMs: 0 }).getCreditCardWorkspace(), []);
  await assert.rejects(workspace({ scenario: "error", latencyMs: 0 }).getCreditCardWorkspace(), DemoApiError);
});

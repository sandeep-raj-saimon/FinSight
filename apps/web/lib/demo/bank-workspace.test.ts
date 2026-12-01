import assert from "node:assert/strict";
import test from "node:test";
import { createDemoApi, createDemoWorkspace, DemoApiError, type DashboardCategory } from "./api.ts";

const id = "demo-bank-current-2026-09";
const october = "demo-bank-current-2026-10";
const processing = "demo-bank-savings-2026-11";
const sourceAmount = 58_000;

function readyApi() {
  return createDemoApi({ scenario: "success", latencyMs: 0 });
}

test("bank workspace distinguishes reported balances and pending statuses", async () => {
  const api = readyApi();
  const [current, savings] = await api.getBankWorkspace();
  assert.equal(current.maskedNumber, "•••• 1842");
  assert.equal(savings.kind, "savings");

  const accepted = current.statements.find((statement) => statement.id === october);
  assert.equal(accepted?.status, "accepted");
  assert.equal(accepted.openingBalanceMinor, 2_000_000);
  assert.equal(accepted.closingBalanceMinor, 15_540_000);
  assert.ok(accepted.records.some(({ method, direction, purpose }) => (
    method === "unknown" && direction === "outflow" && purpose === "unknown"
  )));
  assert.ok(accepted.records.every(({ source, accountId }) =>
    source.kind === "statement" && source.statementId === october && accountId === current.id));

  const pending = current.statements.find((statement) => statement.id === id);
  assert.equal(pending?.status, "needs-review");
  assert.equal(pending.candidate.proposedAmountMinor, 85_000);
  assert.equal(pending.candidate.sourceAmountMinor, sourceAmount);
  assert.equal("closingBalanceMinor" in pending, false);
  const savingsImport = savings.statements.find((statement) => statement.id === processing);
  assert.equal(savingsImport?.status, "processing");
  assert.equal("openingBalanceMinor" in savingsImport, false);
});

test("validating a sample against its source accepts it once across bank, ledger and coverage reads", async () => {
  const workspace = createDemoWorkspace();
  const api = workspace({ scenario: "success", latencyMs: 0 });
  const before = await api.getDashboard({ month: "2026-09", accountId: "demo-bank-current" });
  assert.equal(before.coverage[0].status, "missing");
  assert.equal(before.records.length, 0);

  const input = { amountMinor: sourceAmount, category: "groceries" } as const;
  const [receipt, repeated] = await Promise.all([api.reviewBankStatement(id, input), api.reviewBankStatement(id, input)]);
  assert.deepEqual(repeated, receipt);
  assert.equal(receipt.month, "2026-09");
  const detail = await api.getTransactionDetail(receipt.transactionId);
  assert.equal(detail.transaction.amountMinor, sourceAmount);
  assert.equal(detail.transaction.category, "groceries");
  assert.equal(detail.account.id, receipt.accountId);
  assert.equal(detail.statement?.id, receipt.statementId);
  assert.deepEqual(detail.transaction.source, { kind: "statement", statementId: id, page: 2, row: 1 });
  assert.deepEqual(detail.bankReview, {
    proposedAmountMinor: 85_000, sourceAmountMinor: sourceAmount,
    proposedCategory: "dining", acceptedCategory: "groceries",
  });

  const [current] = await api.getBankWorkspace();
  const reviewed = current.statements.find((statement) => statement.id === id);
  assert.equal(reviewed?.status, "accepted");
  assert.equal(reviewed.openingBalanceMinor, undefined);
  assert.equal(reviewed.closingBalanceMinor, undefined);
  assert.deepEqual(reviewed.records.map(({ id }) => id), [receipt.transactionId]);
  const dashboard = await api.getDashboard({ month: receipt.month, accountId: receipt.accountId });
  assert.equal(dashboard.metrics.spending, sourceAmount);
  assert.equal(dashboard.coverage[0].status, "covered");
  assert.equal((await api.getDashboard()).metrics.spending, 800_000);
  assert.equal((await api.getTransactionPage({ month: receipt.month, accountId: receipt.accountId })).total, 1);

  const updated = await api.updateTransactionCategory(receipt.transactionId, "dining");
  assert.deepEqual(updated.bankReview, detail.bankReview);
  assert.equal(updated.transaction.category, "dining");
  const otherScenario = workspace({ scenario: "success", latencyMs: 0 });
  assert.equal((await otherScenario.getTransactionDetail(receipt.transactionId)).transaction.category, "dining");
  await assert.rejects(readyApi().getTransactionDetail(receipt.transactionId), { code: "NOT_FOUND" });
});

test("invalid, conflicting or failed bank reviews leave the synthetic workspace consistent", async () => {
  const workspace = createDemoWorkspace();
  const api = workspace({ scenario: "success", latencyMs: 0 });
  const failing = workspace({ scenario: "error", latencyMs: 0 });
  const empty = workspace({ scenario: "empty", latencyMs: 0 });
  const input = { amountMinor: sourceAmount, category: "dining" } as const;
  await assert.rejects(api.reviewBankStatement(id, { ...input, amountMinor: 58_000.5 }), { code: "INVALID_AMOUNT" });
  await assert.rejects(api.reviewBankStatement(id, { ...input, amountMinor: 85_000 }), { code: "SOURCE_MISMATCH" });
  await assert.rejects(api.reviewBankStatement(id, { ...input, category: "other" as DashboardCategory }), { code: "INVALID_CATEGORY" });
  await assert.rejects(api.reviewBankStatement(processing, input), { code: "NOT_REVIEWABLE" });
  await assert.rejects(api.reviewBankStatement("missing", input), { code: "NOT_FOUND" });
  await assert.rejects(failing.getBankWorkspace(), DemoApiError);
  await assert.rejects(failing.reviewBankStatement(id, input), DemoApiError);
  assert.deepEqual(await empty.getBankWorkspace(), []);
  await assert.rejects(empty.reviewBankStatement(id, input), { code: "NOT_FOUND" });
  assert.equal((await api.getBankWorkspace())[0].statements.find((statement) => statement.id === id)?.status, "needs-review");
  const receipt = await api.reviewBankStatement(id, input);
  await assert.rejects(api.reviewBankStatement(id, { ...input, category: "shopping" }), { code: "ALREADY_REVIEWED" });
  assert.equal((await api.getTransactionDetail(receipt.transactionId)).transaction.category, "dining");
});

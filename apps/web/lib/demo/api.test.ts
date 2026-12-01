import assert from "node:assert/strict";
import test from "node:test";
import { createDemoApi, DemoApiError, type Transaction } from "./api.ts";

test("overview and resource reads return the same synthetic data", async () => {
  const api = createDemoApi({ scenario: "success", latencyMs: 0 });
  const [overview, bankAccounts, creditCards, loans, transactions] = await Promise.all([
    api.getOverview(),
    api.listBankAccounts(),
    api.listCreditCards(),
    api.listLoans(),
    api.listTransactions(),
  ]);
  const resources = { bankAccounts, creditCards, loans, transactions };

  assert.deepEqual(overview, resources);
  for (const records of Object.values(resources)) {
    assert.ok(records.length > 0);
    for (const record of records) {
      assert.match(record.id, /^demo-/);
      assert.equal(record.currency, "INR");
    }
  }
});

test("empty responses use the same contract without any records", async () => {
  const api = createDemoApi({ scenario: "empty", latencyMs: 0 });
  const [overview, bankAccounts, creditCards, loans, transactions] = await Promise.all([
    api.getOverview(),
    api.listBankAccounts(),
    api.listCreditCards(),
    api.listLoans(),
    api.listTransactions(),
  ]);

  assert.deepEqual(overview, { bankAccounts: [], creditCards: [], loans: [], transactions: [] });
  assert.deepEqual(overview, { bankAccounts, creditCards, loans, transactions });
});

test("failure scenario returns a typed unavailable error for each request", async () => {
  const api = createDemoApi({ scenario: "error", latencyMs: 0 });
  const responses = Object.values(api).map(async (request) => {
    await assert.rejects(request(), (error) => {
      assert.ok(error instanceof DemoApiError);
      assert.equal(error.code, "DEMO_UNAVAILABLE");
      return true;
    });
  });

  await Promise.all(responses);
});

test("the mock returns an initially pending response", async () => {
  const api = createDemoApi({ scenario: "success", latencyMs: 0 });
  let settled = false;
  const response = api.getOverview().then(() => {
    settled = true;
  });

  await Promise.resolve();
  assert.equal(settled, false);
  await response;
  assert.equal(settled, true);
});

test("callers cannot mutate later responses", async () => {
  const api = createDemoApi({ scenario: "success", latencyMs: 0 });
  const [account] = await api.listBankAccounts();
  account.statements[0].closingBalanceMinor = 0;
  const [freshAccount] = await api.listBankAccounts();

  assert.notEqual(freshAccount.statements[0].closingBalanceMinor, 0);
});

function netMovement(records: Transaction[]): number {
  return records.reduce((total, { direction, amountMinor }) => {
    return direction === "inflow" || direction === "liability-increase"
      ? total + amountMinor
      : total - amountMinor;
  }, 0);
}

test("synthetic transactions resolve to accounts, source periods and statement balances", async () => {
  const { bankAccounts, creditCards, transactions } = await createDemoApi({
    scenario: "success",
    latencyMs: 0,
  }).getOverview();

  const accounts = [...bankAccounts, ...creditCards];
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  assert.equal(new Set(transactions.map(({ id }) => id)).size, transactions.length);

  for (const transaction of transactions) {
    const account = accountById.get(transaction.accountId);
    assert.ok(account);
    assert.match(account.maskedNumber, /^•••• [0-9]{4}$/);
    assert.equal(transaction.currency, account.currency);
    assert.ok(Number.isSafeInteger(transaction.amountMinor) && transaction.amountMinor > 0);
    const { source } = transaction;
    if (source.kind === "statement") {
      const statement = account.statements.find(({ id }) => id === source.statementId);
      assert.ok(statement, `Missing statement for ${transaction.id}`);
      assert.ok(transaction.date >= statement.periodStart && transaction.date <= statement.periodEnd);
      assert.ok(source.page > 0 && source.row > 0);
    }
  }

  for (const account of accounts) {
    for (const statement of account.statements) {
      const rows = transactions.filter(({ source }) => (
        source.kind === "statement" && source.statementId === statement.id
      ));
      const closingBalance = "statementBalanceMinor" in statement
        ? statement.statementBalanceMinor : statement.closingBalanceMinor;
      if (statement.openingBalanceMinor !== undefined && closingBalance !== undefined) {
        assert.equal(statement.openingBalanceMinor + netMovement(rows), closingBalance, statement.id);
      }
    }
  }

  for (const card of creditCards) {
    const [latestStatement] = card.statements;
    const newerRows = transactions.filter(({ accountId, date }) => (
      accountId === card.id && date > latestStatement.periodEnd && date <= card.outstandingAsOf
    ));
    assert.equal(card.statementBalanceMinor, latestStatement.statementBalanceMinor);
    assert.equal(card.statementBalanceMinor + netMovement(newerRows), card.currentOutstandingMinor);
  }

  const octoberPurchases = transactions.filter(({ date, purpose }) => (
    date.startsWith("2026-10-") && purpose === "expense"
  ));
  assert.equal(octoberPurchases.reduce((total, row) => total + row.amountMinor, 0), 800_000);
});

test("the synthetic loan schedule matches principal, monthly interest and the bank payment", async () => {
  const { loans: [loan], transactions } = await createDemoApi({
    scenario: "success",
    latencyMs: 0,
  }).getOverview();

  let scheduledPrincipal = loan.originalPrincipalMinor;
  let currentPrincipal = loan.originalPrincipalMinor;
  for (const installment of loan.installments) {
    assert.equal(
      installment.interestMinor,
      Math.round(scheduledPrincipal * loan.annualInterestBasisPoints / 10_000 / 12),
    );
    scheduledPrincipal -= installment.principalMinor;
    if (installment.status === "paid") {
      const payment = transactions.find(({ id }) => id === installment.paymentTransactionId);
      assert.ok(payment);
      assert.equal(payment.date, installment.dueDate);
      assert.equal(payment.amountMinor, installment.principalMinor + installment.interestMinor);
      assert.equal(payment.direction, "outflow");
      assert.equal(payment.purpose, "liability-repayment");
      currentPrincipal -= installment.principalMinor;
    }
  }
  assert.equal(scheduledPrincipal, 0);
  assert.equal(currentPrincipal, loan.outstandingMinor);
});

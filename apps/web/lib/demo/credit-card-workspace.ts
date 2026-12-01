import type { DemoCreditCard, DemoCreditCardActivity, DemoOverview, Transaction } from "./types.ts";

function summarizeActivity(records: Transaction[]): DemoCreditCardActivity {
  let spendingMinor = 0;
  let paymentsMinor = 0;
  for (const { direction, purpose, amountMinor } of records) {
    if (direction === "liability-increase" && purpose === "expense") spendingMinor += amountMinor;
    if (direction === "liability-decrease" && purpose === "liability-repayment") paymentsMinor += amountMinor;
  }
  return { records, spendingMinor, paymentsMinor };
}

export function readCreditCardWorkspace(overview: DemoOverview): DemoCreditCard[] {
  return overview.creditCards.map(({ id, name, maskedNumber, currency, currentOutstandingMinor, outstandingAsOf, statements }) => {
    const records = overview.transactions.filter(({ accountId }) => accountId === id)
      .sort((first, second) => second.date.localeCompare(first.date) || first.id.localeCompare(second.id));
    const cycles = [...statements].sort((first, second) => second.periodEnd.localeCompare(first.periodEnd)).map((statement) => ({
      ...statement,
      activity: summarizeActivity(records.filter(({ source }) => source.kind === "statement" && source.statementId === statement.id)),
    }));
    const latestEnd = cycles[0]?.periodEnd;
    const sinceLatestStatement = summarizeActivity(records.filter(({ date }) =>
      (!latestEnd || date > latestEnd) && date <= outstandingAsOf));

    return {
      id, name, maskedNumber, currency, currentOutstandingMinor, outstandingAsOf,
      statements: cycles,
      sinceLatestStatement,
    };
  });
}

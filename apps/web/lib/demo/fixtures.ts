import type { BankStatement, CardStatement, DemoOverview, Transaction, TransactionSource } from "./types.ts";

const currency = "INR";
const septemberStart = "2026-09-01";
const septemberEnd = "2026-09-30";
const octoberStart = "2026-10-01";
const octoberEnd = "2026-10-31";
const activityAsOf = "2026-11-08";

const currentAccountId = "demo-bank-current";
const savingsAccountId = "demo-bank-savings";
const everydayCardId = "demo-card-everyday";
const travelCardId = "demo-card-travel";
const loanPaymentId = "demo-tx-loan-payment";

const currentOctober = {
  id: "demo-bank-current-2026-10",
  periodStart: octoberStart,
  periodEnd: octoberEnd,
  openingBalanceMinor: 2_000_000,
  closingBalanceMinor: 15_540_000,
} satisfies BankStatement;

const savingsOctober = {
  id: "demo-bank-savings-2026-10",
  periodStart: octoberStart,
  periodEnd: octoberEnd,
  openingBalanceMinor: 200_000,
  closingBalanceMinor: 700_000,
} satisfies BankStatement;

const everydaySeptember: CardStatement = {
  id: "demo-card-everyday-2026-09",
  periodStart: septemberStart,
  periodEnd: septemberEnd,
  openingBalanceMinor: 0,
  statementBalanceMinor: 2_670_000,
  minimumDueMinor: 133_500,
  dueDate: "2026-10-20",
};

const everydayOctober: CardStatement = {
  id: "demo-card-everyday-2026-10",
  periodStart: octoberStart,
  periodEnd: octoberEnd,
  openingBalanceMinor: everydaySeptember.statementBalanceMinor,
  statementBalanceMinor: 500_000,
  minimumDueMinor: 25_000,
  dueDate: "2026-11-20",
};

const travelOctober: CardStatement = {
  id: "demo-card-travel-2026-10",
  periodStart: "2026-10-12",
  periodEnd: octoberEnd,
  openingBalanceMinor: 0,
  statementBalanceMinor: 0,
  minimumDueMinor: 0,
  dueDate: "2026-11-20",
};

function statementRow(statementId: string, page: number, row: number): TransactionSource {
  return { kind: "statement", statementId, page, row };
}

const travelPurchaseMinor = 240_000;
const loanPrincipalMinor = 2_400_000;

// Adapted from the October walkthrough in docs/product/prototype.html.
const transactions: Transaction[] = [
  {
    id: "demo-tx-travel-purchase",
    accountId: travelCardId,
    name: "Transit & Rail",
    date: "2026-11-07",
    amountMinor: travelPurchaseMinor,
    currency,
    direction: "liability-increase",
    method: "credit-card",
    purpose: "expense",
    source: { kind: "account-activity", reference: "demo-travel-november-01" },
  },
  {
    id: loanPaymentId,
    accountId: currentAccountId,
    name: "Equipment loan instalment",
    date: "2026-11-05",
    amountMinor: 624_000,
    currency,
    direction: "outflow",
    method: "bank-transfer",
    purpose: "liability-repayment",
    source: { kind: "account-activity", reference: "demo-current-november-01" },
  },
  {
    id: "demo-tx-card-payment",
    accountId: everydayCardId,
    name: "Payment received",
    date: "2026-10-31",
    amountMinor: 500_000,
    currency,
    direction: "liability-decrease",
    method: "bank-transfer",
    purpose: "liability-repayment",
    source: statementRow(everydayOctober.id, 1, 3),
  },
  {
    id: "demo-tx-salary",
    accountId: currentAccountId,
    name: "Employer payroll",
    date: "2026-10-30",
    amountMinor: 15_000_000,
    currency,
    direction: "inflow",
    method: "bank-transfer",
    purpose: "income",
    source: statementRow(currentOctober.id, 2, 6),
  },
  {
    id: "demo-tx-bank-card-payment",
    accountId: currentAccountId,
    name: "Everyday card payment",
    date: "2026-10-30",
    amountMinor: 500_000,
    currency,
    direction: "outflow",
    method: "bank-transfer",
    purpose: "liability-repayment",
    source: statementRow(currentOctober.id, 2, 5),
  },
  {
    id: "demo-tx-savings-deposit",
    accountId: savingsAccountId,
    name: "Incoming transfer",
    date: "2026-10-29",
    amountMinor: 500_000,
    currency,
    direction: "inflow",
    method: "bank-transfer",
    purpose: "unknown",
    source: statementRow(savingsOctober.id, 1, 1),
  },
  {
    id: "demo-tx-savings-transfer",
    accountId: currentAccountId,
    name: "Transfer to savings",
    date: "2026-10-28",
    amountMinor: 500_000,
    currency,
    direction: "outflow",
    method: "bank-transfer",
    purpose: "unknown",
    source: statementRow(currentOctober.id, 2, 4),
  },
  {
    id: "demo-tx-dining",
    accountId: currentAccountId,
    name: "Copper Table",
    date: "2026-10-27",
    amountMinor: 100_000,
    currency,
    direction: "outflow",
    method: "upi",
    purpose: "expense",
    category: "dining",
    source: statementRow(currentOctober.id, 2, 3),
  },
  {
    id: "demo-tx-atm",
    accountId: currentAccountId,
    name: "Harbour ATM",
    date: "2026-10-26",
    amountMinor: 100_000,
    currency,
    direction: "outflow",
    method: "atm",
    purpose: "cash-withdrawal",
    source: statementRow(currentOctober.id, 2, 2),
  },
  {
    id: "demo-tx-grocery",
    accountId: currentAccountId,
    name: "The Market Co.",
    date: "2026-10-25",
    amountMinor: 200_000,
    currency,
    direction: "outflow",
    method: "debit-card",
    purpose: "expense",
    category: "groceries",
    source: statementRow(currentOctober.id, 2, 1),
  },
  {
    id: "demo-tx-adjustment",
    accountId: currentAccountId,
    name: "Unlabelled adjustment",
    date: "2026-10-23",
    amountMinor: 60_000,
    currency,
    direction: "outflow",
    method: "unknown",
    purpose: "unknown",
    source: statementRow(currentOctober.id, 1, 1),
  },
  {
    id: "demo-tx-external-card-payment",
    accountId: everydayCardId,
    name: "Payment from an external account",
    date: "2026-10-19",
    amountMinor: 2_170_000,
    currency,
    direction: "liability-decrease",
    method: "bank-transfer",
    purpose: "liability-repayment",
    source: statementRow(everydayOctober.id, 1, 2),
  },
  {
    id: "demo-tx-shopping",
    accountId: everydayCardId,
    name: "Fieldwork Supply",
    date: "2026-10-16",
    amountMinor: 500_000,
    currency,
    direction: "liability-increase",
    method: "credit-card",
    purpose: "expense",
    category: "shopping",
    source: statementRow(everydayOctober.id, 1, 1),
  },
  {
    id: "demo-tx-september-dining",
    accountId: everydayCardId,
    name: "Copper Table",
    date: "2026-09-20",
    amountMinor: 420_000,
    currency,
    direction: "liability-increase",
    method: "credit-card",
    purpose: "expense",
    category: "dining",
    source: statementRow(everydaySeptember.id, 2, 1),
  },
  {
    id: "demo-tx-september-grocery",
    accountId: everydayCardId,
    name: "The Market Co.",
    date: "2026-09-14",
    amountMinor: 650_000,
    currency,
    direction: "liability-increase",
    method: "credit-card",
    purpose: "expense",
    category: "groceries",
    source: statementRow(everydaySeptember.id, 1, 2),
  },
  {
    id: "demo-tx-september-shopping",
    accountId: everydayCardId,
    name: "Fieldwork Supply",
    date: "2026-09-03",
    amountMinor: 1_600_000,
    currency,
    direction: "liability-increase",
    method: "credit-card",
    purpose: "expense",
    category: "shopping",
    source: statementRow(everydaySeptember.id, 1, 1),
  },
];

export const populatedOverview: DemoOverview = {
  bankAccounts: [
    {
      id: currentAccountId,
      name: "Harbour current",
      kind: "current",
      maskedNumber: "•••• 1842",
      currency,
      balanceMinor: currentOctober.closingBalanceMinor,
      balanceAsOf: currentOctober.periodEnd,
      statements: [currentOctober],
    },
    {
      id: savingsAccountId,
      name: "Harbour savings",
      kind: "savings",
      maskedNumber: "•••• 9031",
      currency,
      balanceMinor: savingsOctober.closingBalanceMinor,
      balanceAsOf: savingsOctober.periodEnd,
      statements: [savingsOctober],
    },
  ],
  creditCards: [
    {
      id: everydayCardId,
      name: "Everyday credit",
      maskedNumber: "•••• 4821",
      currency,
      statementBalanceMinor: everydayOctober.statementBalanceMinor,
      currentOutstandingMinor: everydayOctober.statementBalanceMinor,
      outstandingAsOf: activityAsOf,
      statements: [everydayOctober, everydaySeptember],
    },
    {
      id: travelCardId,
      name: "Travel credit",
      maskedNumber: "•••• 7625",
      currency,
      statementBalanceMinor: travelOctober.statementBalanceMinor,
      currentOutstandingMinor: travelOctober.statementBalanceMinor + travelPurchaseMinor,
      outstandingAsOf: activityAsOf,
      statements: [travelOctober],
    },
  ],
  loans: [
    {
      id: "demo-loan-equipment",
      name: "Equipment loan",
      currency,
      originalPrincipalMinor: loanPrincipalMinor,
      outstandingMinor: 1_800_000,
      outstandingAsOf: activityAsOf,
      annualInterestBasisPoints: 1_200,
      // The illustrative schedule repays equal principal and 1% monthly interest.
      installments: [
        { dueDate: "2026-11-05", principalMinor: 600_000, interestMinor: 24_000, status: "paid", paymentTransactionId: loanPaymentId },
        { dueDate: "2026-12-05", principalMinor: 600_000, interestMinor: 18_000, status: "scheduled" },
        { dueDate: "2027-01-05", principalMinor: 600_000, interestMinor: 12_000, status: "scheduled" },
        { dueDate: "2027-02-05", principalMinor: 600_000, interestMinor: 6_000, status: "scheduled" },
      ],
    },
  ],
  transactions,
};

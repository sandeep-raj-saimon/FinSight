export type DemoScenario = "success" | "empty" | "error";

type Currency = "INR";

export interface StatementPeriod {
  id: string;
  periodStart: string;
  periodEnd: string;
}

export interface BankStatement extends StatementPeriod {
  openingBalanceMinor: number;
  closingBalanceMinor: number;
}

export interface BankAccount {
  id: string;
  name: string;
  kind: "current" | "savings";
  maskedNumber: string;
  currency: Currency;
  balanceMinor: number;
  balanceAsOf: string;
  statements: BankStatement[];
}

export interface CardStatement extends StatementPeriod {
  openingBalanceMinor: number;
  statementBalanceMinor: number;
  minimumDueMinor: number;
  dueDate: string;
}

export interface CreditCard {
  id: string;
  name: string;
  maskedNumber: string;
  currency: Currency;
  statementBalanceMinor: number;
  currentOutstandingMinor: number;
  outstandingAsOf: string;
  statements: CardStatement[];
}

export interface LoanInstallment {
  dueDate: string;
  principalMinor: number;
  interestMinor: number;
  status: "paid" | "scheduled";
  paymentTransactionId?: string;
}

export interface Loan {
  id: string;
  name: string;
  currency: Currency;
  originalPrincipalMinor: number;
  outstandingMinor: number;
  outstandingAsOf: string;
  annualInterestBasisPoints: number;
  installments: LoanInstallment[];
}

export type TransactionDirection = "inflow" | "outflow" | "liability-increase" | "liability-decrease";

export type TransactionSource =
  | { kind: "statement"; statementId: string; page: number; row: number }
  | { kind: "account-activity"; reference: string };

export interface Transaction {
  id: string;
  accountId: string;
  name: string;
  date: string;
  amountMinor: number;
  currency: Currency;
  direction: TransactionDirection;
  method: "bank-transfer" | "credit-card" | "debit-card" | "upi" | "atm" | "unknown";
  purpose: "expense" | "income" | "liability-repayment" | "cash-withdrawal" | "unknown";
  category?: "dining" | "groceries" | "shopping";
  source: TransactionSource;
}

export interface DemoOverview {
  bankAccounts: BankAccount[];
  creditCards: CreditCard[];
  loans: Loan[];
  transactions: Transaction[];
}

export interface DemoApi {
  getOverview(): Promise<DemoOverview>;
  listBankAccounts(): Promise<BankAccount[]>;
  listCreditCards(): Promise<CreditCard[]>;
  listLoans(): Promise<Loan[]>;
  listTransactions(): Promise<Transaction[]>;
}

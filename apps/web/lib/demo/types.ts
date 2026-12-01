export type DemoScenario = "success" | "empty" | "error";

type Currency = "INR";

export interface StatementPeriod {
  id: string;
  periodStart: string;
  periodEnd: string;
}

export interface BankStatement extends StatementPeriod {
  openingBalanceMinor?: number;
  closingBalanceMinor?: number;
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

export type DashboardCategory = NonNullable<Transaction["category"]> | "uncategorized";

export interface DashboardFilters {
  month?: string;
  accountId?: string;
  method?: Transaction["method"];
  category?: DashboardCategory;
}

export interface DemoDashboard {
  month: string;
  months: string[];
  accounts: Array<{ id: string; name: string; maskedNumber: string; kind: "bank" | "card" }>;
  methods: Transaction["method"][];
  categories: DashboardCategory[];
  metrics: {
    spending: number;
    income: number;
    incomeCount: number;
    purchaseCount: number;
    bankRecordCount: number;
    inflows: number;
    outflows: number;
  };
  trend: Array<{ month: string; spending: number }>;
  byCategory: Array<{ category: DashboardCategory; amountMinor: number }>;
  byMethod: Array<{ method: Transaction["method"]; amountMinor: number }>;
  byAccount: Array<{ accountId: string; amountMinor: number }>;
  coverage: Array<{ accountId: string; statements: StatementPeriod[]; status: "covered" | "partial" | "missing" }>;
  unresolved: { purpose: number; method: number; category: number };
  obligations: Array<{ accountId: string; statement: CardStatement }>;
  records: Transaction[];
  loans: Loan[];
  currency: Currency;
}

export interface TransactionFilters extends DashboardFilters {
  search?: string;
  page?: number;
  purpose?: Transaction["purpose"];
}

export interface DemoTransactionPage {
  records: Transaction[];
  total: number;
  page: number;
  pageCount: number;
  workspaceEmpty: boolean;
  months: string[];
  accounts: DemoDashboard["accounts"];
  methods: Transaction["method"][];
  categories: DashboardCategory[];
  purposes: Transaction["purpose"][];
}

export interface DemoCategoryRevision {
  from: DashboardCategory;
  to: DashboardCategory;
}

export interface DemoTransactionDetail {
  transaction: Transaction;
  account: DemoDashboard["accounts"][number];
  statement?: StatementPeriod;
  revisions: DemoCategoryRevision[];
  bankReview?: DemoBankReviewEvidence;
}

export interface DemoBankReviewCandidate {
  name: string;
  date: string;
  method: Transaction["method"];
  purpose: Transaction["purpose"];
  direction: TransactionDirection;
  page: number;
  row: number;
  proposedAmountMinor: number;
  sourceAmountMinor: number;
  category: DashboardCategory;
}

export type DemoBankStatement = StatementPeriod & { name: string } & (
  | { status: "accepted"; openingBalanceMinor?: number; closingBalanceMinor?: number; records: Transaction[] }
  | { status: "processing" }
  | { status: "needs-review"; candidate: DemoBankReviewCandidate }
);

export interface DemoBankAccount {
  id: string;
  name: string;
  kind: BankAccount["kind"];
  maskedNumber: string;
  currency: Currency;
  statements: DemoBankStatement[];
}

export interface DemoBankReviewInput {
  amountMinor: number;
  category: DashboardCategory;
}

export interface DemoBankReviewReceipt {
  statementId: string;
  accountId: string;
  transactionId: string;
  month: string;
}

export interface DemoBankReviewEvidence {
  proposedAmountMinor: number;
  sourceAmountMinor: number;
  proposedCategory: DashboardCategory;
  acceptedCategory: DashboardCategory;
}

export interface DemoCreditCardActivity {
  records: Transaction[];
  spendingMinor: number;
  paymentsMinor: number;
}

export interface DemoCreditCardCycle extends CardStatement {
  activity: DemoCreditCardActivity;
}

export interface DemoCreditCard extends Omit<CreditCard, "statementBalanceMinor" | "statements"> {
  statements: DemoCreditCardCycle[];
  sinceLatestStatement: DemoCreditCardActivity;
}

export interface DemoApi {
  getOverview(): Promise<DemoOverview>;
  getDashboard(filters?: DashboardFilters): Promise<DemoDashboard>;
  listBankAccounts(): Promise<BankAccount[]>;
  getBankWorkspace(): Promise<DemoBankAccount[]>;
  reviewBankStatement(statementId: string, input: DemoBankReviewInput): Promise<DemoBankReviewReceipt>;
  listCreditCards(): Promise<CreditCard[]>;
  getCreditCardWorkspace(): Promise<DemoCreditCard[]>;
  listLoans(): Promise<Loan[]>;
  listTransactions(): Promise<Transaction[]>;
  getTransactionPage(filters?: TransactionFilters): Promise<DemoTransactionPage>;
  getTransactionDetail(id: string): Promise<DemoTransactionDetail>;
  updateTransactionCategory(id: string, category: DashboardCategory): Promise<DemoTransactionDetail>;
}

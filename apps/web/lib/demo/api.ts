import { acceptBankReview, readBankWorkspace, type AcceptedBankReview } from "./bank-workspace.ts";
import { readCreditCardWorkspace } from "./credit-card-workspace.ts";
import { buildDashboard } from "./dashboard.ts";
import { populatedOverview } from "./fixtures.ts";
import { DemoTransactionError, demoTransactionCategories, queryTransactions, readTransactionDetail } from "./transactions.ts";
import type { DemoApi, DemoCategoryRevision, DemoOverview, DemoScenario } from "./types.ts";

export { DemoBankReviewError } from "./bank-workspace.ts";
export { DemoTransactionError, demoTransactionCategories } from "./transactions.ts";
export type {
  BankAccount,
  BankStatement,
  CardStatement,
  CreditCard,
  DashboardCategory,
  DashboardFilters,
  DemoDashboard,
  DemoApi,
  DemoBankAccount,
  DemoBankReviewCandidate,
  DemoBankReviewEvidence,
  DemoBankReviewInput,
  DemoBankReviewReceipt,
  DemoBankStatement,
  DemoCreditCard,
  DemoCreditCardActivity,
  DemoCreditCardCycle,
  DemoCategoryRevision,
  DemoOverview,
  DemoScenario,
  DemoTransactionDetail,
  DemoTransactionPage,
  Loan,
  LoanInstallment,
  StatementPeriod,
  Transaction,
  TransactionDirection,
  TransactionFilters,
  TransactionSource,
} from "./types.ts";

const emptyOverview: DemoOverview = {
  bankAccounts: [],
  creditCards: [],
  loans: [],
  transactions: [],
};

export class DemoApiError extends Error {
  readonly code = "DEMO_UNAVAILABLE";

  constructor() {
    super("The demo API is temporarily unavailable.");
    this.name = "DemoApiError";
  }
}

type DemoApiOptions = { scenario: DemoScenario; latencyMs?: number };

export function createDemoWorkspace() {
  const revisions = new Map<string, DemoCategoryRevision[]>();
  const bankReviews = new Map<string, AcceptedBankReview>();

  return ({ scenario, latencyMs = 350 }: DemoApiOptions): DemoApi => {
    function snapshot(): DemoOverview {
      if (scenario === "empty") return emptyOverview;
      const accepted = [...bankReviews.values()];
      return {
        ...populatedOverview,
        bankAccounts: populatedOverview.bankAccounts.map((account) => ({
          ...account,
          statements: [...account.statements, ...accepted.filter(({ receipt }) => receipt.accountId === account.id)
            .map(({ statement }) => statement)],
        })),
        transactions: [...populatedOverview.transactions, ...accepted.map(({ transaction }) => transaction)].map((transaction) => {
          const latest = revisions.get(transaction.id)?.at(-1);
          return latest ? { ...transaction, category: latest.to === "uncategorized" ? undefined : latest.to } : transaction;
        }),
      };
    }

    async function request<T>(select: (overview: DemoOverview) => T): Promise<T> {
      await new Promise<void>((resolve) => setTimeout(resolve, latencyMs));
      if (scenario === "error") throw new DemoApiError();
      return structuredClone(select(snapshot()));
    }

    function transactionDetail(overview: DemoOverview, id: string) {
      const detail = readTransactionDetail(overview, id, revisions.get(id) ?? []);
      const source = detail.transaction.source;
      const bankReview = source.kind === "statement" ? bankReviews.get(source.statementId)?.evidence : undefined;
      return bankReview ? { ...detail, bankReview } : detail;
    }

    return {
      getOverview: () => request((overview) => overview),
      getDashboard: (filters) => {
        const query = { ...filters };
        return request((overview) => buildDashboard(overview, query));
      },
      listBankAccounts: () => request((overview) => overview.bankAccounts),
      getBankWorkspace: () => request(readBankWorkspace),
      reviewBankStatement: (statementId, input) => {
        const review = { ...input };
        return request((overview) => {
          const accepted = acceptBankReview(overview, statementId, review, bankReviews.get(statementId));
          bankReviews.set(statementId, accepted);
          return accepted.receipt;
        });
      },
      listCreditCards: () => request((overview) => overview.creditCards),
      getCreditCardWorkspace: () => request(readCreditCardWorkspace),
      listLoans: () => request((overview) => overview.loans),
      listTransactions: () => request((overview) => overview.transactions),
      getTransactionPage: (filters) => {
        const query = { ...filters };
        return request((overview) => queryTransactions(overview, query));
      },
      getTransactionDetail: (id) => request((overview) => transactionDetail(overview, id)),
      updateTransactionCategory: (id, category) => request((overview) => {
        if (!demoTransactionCategories.some((allowed) => allowed === category)) {
          throw new DemoTransactionError("INVALID_CATEGORY");
        }
        const detail = transactionDetail(overview, id);
        if (detail.transaction.purpose !== "expense") throw new DemoTransactionError("CATEGORY_NOT_EDITABLE");
        const from = detail.transaction.category ?? "uncategorized";
        if (from === category) return detail;
        const history: DemoCategoryRevision[] = [...detail.revisions, { from, to: category }];
        revisions.set(id, history);
        return transactionDetail(snapshot(), id);
      }),
    };
  };
}

export function createDemoApi(options: DemoApiOptions): DemoApi {
  return createDemoWorkspace()(options);
}

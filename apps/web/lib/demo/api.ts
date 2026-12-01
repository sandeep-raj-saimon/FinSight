import { buildDashboard } from "./dashboard.ts";
import { populatedOverview } from "./fixtures.ts";
import { DemoTransactionError, demoTransactionCategories, queryTransactions, readTransactionDetail } from "./transactions.ts";
import type { DemoApi, DemoCategoryRevision, DemoOverview, DemoScenario } from "./types.ts";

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

  return ({ scenario, latencyMs = 350 }: DemoApiOptions): DemoApi => {
    function snapshot(): DemoOverview {
      if (scenario === "empty") return emptyOverview;
      return {
        ...populatedOverview,
        transactions: populatedOverview.transactions.map((transaction) => {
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

    return {
      getOverview: () => request((overview) => overview),
      getDashboard: (filters) => {
        const query = { ...filters };
        return request((overview) => buildDashboard(overview, query));
      },
      listBankAccounts: () => request((overview) => overview.bankAccounts),
      listCreditCards: () => request((overview) => overview.creditCards),
      listLoans: () => request((overview) => overview.loans),
      listTransactions: () => request((overview) => overview.transactions),
      getTransactionPage: (filters) => {
        const query = { ...filters };
        return request((overview) => queryTransactions(overview, query));
      },
      getTransactionDetail: (id) => request((overview) => readTransactionDetail(overview, id, revisions.get(id) ?? [])),
      updateTransactionCategory: (id, category) => request((overview) => {
        if (!demoTransactionCategories.some((allowed) => allowed === category)) {
          throw new DemoTransactionError("INVALID_CATEGORY");
        }
        const detail = readTransactionDetail(overview, id, revisions.get(id) ?? []);
        if (detail.transaction.purpose !== "expense") throw new DemoTransactionError("CATEGORY_NOT_EDITABLE");
        const from = detail.transaction.category ?? "uncategorized";
        if (from === category) return detail;
        const history: DemoCategoryRevision[] = [...detail.revisions, { from, to: category }];
        revisions.set(id, history);
        return readTransactionDetail(snapshot(), id, history);
      }),
    };
  };
}

export function createDemoApi(options: DemoApiOptions): DemoApi {
  return createDemoWorkspace()(options);
}

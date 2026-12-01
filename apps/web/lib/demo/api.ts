import { buildDashboard } from "./dashboard.ts";
import { populatedOverview } from "./fixtures.ts";
import type { DemoApi, DemoOverview, DemoScenario } from "./types.ts";

export type {
  BankAccount,
  BankStatement,
  CardStatement,
  CreditCard,
  DashboardCategory,
  DashboardFilters,
  DemoDashboard,
  DemoApi,
  DemoOverview,
  DemoScenario,
  Loan,
  LoanInstallment,
  Transaction,
  TransactionDirection,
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

export function createDemoApi({
  scenario,
  latencyMs = 350,
}: {
  scenario: DemoScenario;
  latencyMs?: number;
}): DemoApi {
  async function request<T>(select: (overview: DemoOverview) => T): Promise<T> {
    await new Promise<void>((resolve) => setTimeout(resolve, latencyMs));
    if (scenario === "error") throw new DemoApiError();
    const overview = scenario === "empty" ? emptyOverview : populatedOverview;
    return structuredClone(select(overview));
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
  };
}

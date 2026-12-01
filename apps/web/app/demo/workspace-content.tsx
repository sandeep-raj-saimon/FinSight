"use client";

import type { DemoApi, TransactionFilters } from "../../lib/demo/api";
import { BankAccounts } from "./bank-accounts";
import { CreditCards } from "./credit-cards";
import { Dashboard } from "./dashboard";
import { Transactions } from "./transactions";
import styles from "./preview.module.css";

export type WorkspaceView = "overview" | "transactions" | "bank" | "cards";
export type WorkspaceNavigate = (view: WorkspaceView, filters?: TransactionFilters, recordId?: string) => void;

const copy: Record<WorkspaceView, { heading: string; description: string }> = {
  overview: { heading: "Overview", description: "Spending, income and cashflow across your recorded accounts." },
  transactions: { heading: "Transactions", description: "Search recorded entries and inspect their sample sources." },
  bank: { heading: "Bank accounts", description: "Inspect statement periods, available balances and recorded activity." },
  cards: { heading: "Credit cards", description: "Review statement balances, due dates and current outstanding." },
};

export function WorkspaceContent({
  view, api, navigate, restoreSample, transactionFilters, transactionRecordId,
}: {
  view: WorkspaceView;
  api: DemoApi;
  navigate: WorkspaceNavigate;
  restoreSample: () => void;
  transactionFilters: TransactionFilters;
  transactionRecordId?: string;
}) {
  return (
    <>
      <div className={styles.intro}>
        <h1>{copy[view].heading}</h1>
        <p>{copy[view].description}</p>
      </div>
      {view === "overview" && <Dashboard api={api} navigate={navigate} restoreSample={restoreSample} />}
      {view === "transactions" && <Transactions api={api} initialFilters={transactionFilters}
        initialRecordId={transactionRecordId} restoreSample={restoreSample} />}
      {view === "bank" && <BankAccounts api={api} navigate={navigate} restoreSample={restoreSample} />}
      {view === "cards" && <CreditCards api={api} navigate={navigate} restoreSample={restoreSample} />}
    </>
  );
}

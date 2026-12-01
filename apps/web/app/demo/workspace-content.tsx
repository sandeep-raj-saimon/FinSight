"use client";

import { useEffect, useState } from "react";
import type { DemoApi, DemoOverview, TransactionFilters } from "../../lib/demo/api";
import { Dashboard } from "./dashboard";
import { Transactions } from "./transactions";
import { formatDate, money } from "./workspace-display";
import styles from "./preview.module.css";

export type WorkspaceView = "overview" | "transactions" | "bank" | "cards";
export type WorkspaceNavigate = (view: WorkspaceView, filters?: TransactionFilters, recordId?: string) => void;

type Response =
  | { status: "loading" | "error" }
  | { status: "loaded"; data: DemoOverview };

const copy: Record<WorkspaceView, { heading: string; description: string }> = {
  overview: { heading: "Overview", description: "Spending, income and cashflow across your recorded accounts." },
  transactions: { heading: "Transactions", description: "Search recorded entries and inspect their sample sources." },
  bank: { heading: "Bank accounts", description: "Inspect masked accounts and their latest statement balances." },
  cards: { heading: "Credit cards", description: "Review statement balances, due dates and current outstanding." },
};

function Records({ view, data }: { view: "bank" | "cards"; data: DemoOverview }) {
  if (![data.bankAccounts, data.creditCards, data.loans, data.transactions].some(({ length }) => length)) {
    return <p className={styles.card} role="status">This demo workspace has no financial records.</p>;
  }
  if (view === "bank") {
    return <div className={styles.grid}>{data.bankAccounts.map(({ id, name, maskedNumber, balanceMinor, balanceAsOf }) => (
      <section className={styles.card} key={id}>
        <h2>{name} · {maskedNumber}</h2>
        <dl className={styles.balances}>
          <dt>Statement balance as of {formatDate(balanceAsOf)}</dt><dd>{money(balanceMinor)}</dd>
        </dl>
      </section>
    ))}</div>;
  }
  return <div className={styles.grid}>{data.creditCards.map((card) => {
    const latest = card.statements[0];
    return <section className={styles.card} key={card.id}>
      <h2>{card.name} · {card.maskedNumber}</h2>
      <dl className={styles.balances}>
        <dt>Latest statement balance</dt><dd>{money(card.statementBalanceMinor)}</dd>
        <dt>Outstanding as of {formatDate(card.outstandingAsOf)}</dt><dd>{money(card.currentOutstandingMinor)}</dd>
      </dl>
      {latest && latest.statementBalanceMinor > 0 && <p className={styles.caption}>
        Statement payment due {formatDate(latest.dueDate)}
      </p>}
    </section>;
  })}</div>;
}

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
      {(view === "bank" || view === "cards") && <WorkspaceResponse view={view} api={api} restoreSample={restoreSample} />}
    </>
  );
}

function WorkspaceResponse({ view, api, restoreSample }: {
  view: "bank" | "cards";
  api: DemoApi;
  restoreSample: () => void;
}) {
  const [response, setResponse] = useState<Response>({ status: "loading" });
  useEffect(() => {
    let current = true;
    api.getOverview().then(
      (data) => { if (current) setResponse({ status: "loaded", data }); },
      () => { if (current) setResponse({ status: "error" }); },
    );
    return () => { current = false; };
  }, [api]);

  if (response.status === "loaded") return <Records view={view} data={response.data} />;
  if (response.status === "loading") {
    return <p className={styles.card} role="status">Loading sample financial records…</p>;
  }
  return (
    <section className={styles.card} aria-label="Demo API error">
      <h2 role="alert">The simulated API could not load the workspace.</h2>
      <button className={styles.textbtn} type="button" onClick={restoreSample}>Restore sample data</button>
    </section>
  );
}

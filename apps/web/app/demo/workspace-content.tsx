"use client";

import { useEffect, useState } from "react";
import type { CreditCard, DemoApi, TransactionFilters } from "../../lib/demo/api";
import { BankAccounts } from "./bank-accounts";
import { Dashboard } from "./dashboard";
import { Transactions } from "./transactions";
import { formatDate, money } from "./workspace-display";
import styles from "./preview.module.css";

export type WorkspaceView = "overview" | "transactions" | "bank" | "cards";
export type WorkspaceNavigate = (view: WorkspaceView, filters?: TransactionFilters, recordId?: string) => void;

type Response =
  | { status: "loading" | "error" }
  | { status: "loaded"; data: CreditCard[] };

const copy: Record<WorkspaceView, { heading: string; description: string }> = {
  overview: { heading: "Overview", description: "Spending, income and cashflow across your recorded accounts." },
  transactions: { heading: "Transactions", description: "Search recorded entries and inspect their sample sources." },
  bank: { heading: "Bank accounts", description: "Inspect statement periods, available balances and recorded activity." },
  cards: { heading: "Credit cards", description: "Review statement balances, due dates and current outstanding." },
};

function CardRecords({ data }: { data: CreditCard[] }) {
  if (!data.length) {
    return <p className={styles.card} role="status">This demo workspace has no credit cards.</p>;
  }
  return <div className={styles.grid}>{data.map((card) => {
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
      {view === "bank" && <BankAccounts api={api} navigate={navigate} restoreSample={restoreSample} />}
      {view === "cards" && <CardResponse api={api} restoreSample={restoreSample} />}
    </>
  );
}

function CardResponse({ api, restoreSample }: {
  api: DemoApi;
  restoreSample: () => void;
}) {
  const [response, setResponse] = useState<Response>({ status: "loading" });
  useEffect(() => {
    let current = true;
    api.listCreditCards().then(
      (data) => { if (current) setResponse({ status: "loaded", data }); },
      () => { if (current) setResponse({ status: "error" }); },
    );
    return () => { current = false; };
  }, [api]);

  if (response.status === "loaded") return <CardRecords data={response.data} />;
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

"use client";

import { useEffect, useState } from "react";
import type { DemoApi, DemoCreditCard, DemoCreditCardCycle, Transaction } from "../../lib/demo/api";
import type { WorkspaceNavigate } from "./workspace-content";
import { formatDate, money, TransactionTable } from "./workspace-display";
import shared from "./preview.module.css";
import styles from "./credit-cards.module.css";

type ActivityFilter = "all" | "purchases" | "payments";

type Response =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; cards: DemoCreditCard[] };

const sinceLatest = "since-latest";

function isActivityFilter(value: string): value is ActivityFilter {
  return value === "all" || value === "purchases" || value === "payments";
}

function matchesActivity(record: Transaction, filter: ActivityFilter): boolean {
  if (filter === "purchases") return record.purpose === "expense" && record.direction === "liability-increase";
  if (filter === "payments") return record.purpose === "liability-repayment" && record.direction === "liability-decrease";
  return true;
}

function StatementDetails({ cycle, currency }: { cycle: DemoCreditCardCycle; currency: DemoCreditCard["currency"] }) {
  return (
    <section className={shared.card}>
      <h2>Statement details</h2>
      <p className={shared.caption}>
        <time dateTime={cycle.periodStart}>{formatDate(cycle.periodStart)}</time>
        {" to "}
        <time dateTime={cycle.periodEnd}>{formatDate(cycle.periodEnd)}</time>
        {" · "}{currency}
      </p>
      <dl className={styles.metrics}>
        <div><dt>Opening balance</dt><dd>{money(cycle.openingBalanceMinor)}</dd></div>
        <div><dt>Statement balance as issued</dt><dd>{money(cycle.statementBalanceMinor)}</dd></div>
        <div><dt>Minimum due as issued</dt><dd>{money(cycle.minimumDueMinor)}</dd></div>
        <div>
          <dt>Due date on statement</dt>
          <dd><time dateTime={cycle.dueDate}>{formatDate(cycle.dueDate)}</time></dd>
        </div>
      </dl>
    </section>
  );
}

function CardWorkspace({ cards, navigate }: { cards: DemoCreditCard[]; navigate: WorkspaceNavigate }) {
  const [cardId, setCardId] = useState(cards[0].id);
  const [cycleId, setCycleId] = useState<string>();
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const card = cards.find(({ id }) => id === cardId) ?? cards[0];
  const latest = card.statements[0];
  const cycle = cycleId === sinceLatest ? undefined : card.statements.find(({ id }) => id === cycleId) ?? latest;
  const activity = cycle?.activity ?? card.sinceLatestStatement;
  const records = activity.records.filter((record) => matchesActivity(record, filter));

  return (
    <div className={styles.workspace}>
      <div className={`${shared.filters} ${styles.filters}`}>
        <label>
          <span>Card</span>
          <select value={card.id} onChange={(event) => {
            setCardId(event.currentTarget.value);
            setCycleId(undefined);
          }}>
            {cards.map((entry) => <option value={entry.id} key={entry.id}>{entry.name} · {entry.maskedNumber}</option>)}
          </select>
        </label>
        {latest && (
          <label>
            <span>Billing cycle</span>
            <select value={cycle?.id ?? sinceLatest} onChange={(event) => setCycleId(event.currentTarget.value)}>
              {card.statements.map((entry) => (
                <option value={entry.id} key={entry.id}>
                  {formatDate(entry.periodStart)} – {formatDate(entry.periodEnd)}
                </option>
              ))}
              <option value={sinceLatest}>Since latest statement</option>
            </select>
          </label>
        )}
      </div>

      <section className={shared.card}>
        <h2>{card.name} · {card.maskedNumber}</h2>
        <dl className={`${styles.metrics} ${styles.summary}`}>
          <div>
            <dt>Latest statement balance</dt>
            <dd>{latest ? money(latest.statementBalanceMinor) : "Unavailable"}</dd>
            {latest && <dd className={styles.metricNote}>
              As issued on <time dateTime={latest.periodEnd}>{formatDate(latest.periodEnd)}</time>
            </dd>}
          </div>
          <div>
            <dt>Current outstanding</dt>
            <dd>{money(card.currentOutstandingMinor)}</dd>
            <dd className={styles.metricNote}>
              As of <time dateTime={card.outstandingAsOf}>{formatDate(card.outstandingAsOf)}</time>
            </dd>
          </div>
        </dl>
        {!latest && <p className={shared.caption}>No statements are available for this sample card.</p>}
      </section>

      {cycle && <StatementDetails cycle={cycle} currency={card.currency} />}

      <section className={shared.card}>
        <h2>{cycle ? "Billing cycle activity" : latest ? "Activity since latest statement" : "Recorded card activity"}</h2>
        {!cycle && latest && (
          <p className={shared.caption}>
            After <time dateTime={latest.periodEnd}>{formatDate(latest.periodEnd)}</time>
            {" through "}<time dateTime={card.outstandingAsOf}>{formatDate(card.outstandingAsOf)}</time>
          </p>
        )}
        <dl className={styles.metrics}>
          <div><dt>Recorded purchases</dt><dd>{money(activity.spendingMinor)}</dd></div>
          <div><dt>Recorded payments</dt><dd>{money(activity.paymentsMinor)}</dd></div>
        </dl>
        <p className={shared.caption}>Payments are credits recorded on this card during the selected period.</p>
        <div className={`${shared.filters} ${styles.filters} ${styles.activityFilter}`}>
          <label>
            <span>Activity type</span>
            <select value={filter} onChange={(event) => {
              const value = event.currentTarget.value;
              if (isActivityFilter(value)) setFilter(value);
            }}>
              <option value="all">All activity</option>
              <option value="purchases">Purchases</option>
              <option value="payments">Payments</option>
            </select>
          </label>
        </div>
        <p className={records.length ? shared.sr : shared.caption} role="status">
          {records.length
            ? `${records.length} ${records.length === 1 ? "transaction" : "transactions"} shown.`
            : `No ${filter === "all" ? "recorded activity" : filter} for the selected period.`}
        </p>
        {records.length > 0 && (
          <TransactionTable
            accounts={[card]}
            records={records}
            showClassification
            onRecord={(id) => {
              const record = records.find((entry) => entry.id === id);
              if (record) navigate("transactions", { accountId: card.id, month: record.date.slice(0, 7) }, id);
            }}
          />
        )}
      </section>
    </div>
  );
}

export function CreditCards({ api, navigate, restoreSample }: {
  api: DemoApi;
  navigate: WorkspaceNavigate;
  restoreSample: () => void;
}) {
  const [response, setResponse] = useState<Response>({ status: "loading" });

  useEffect(() => {
    let current = true;
    api.getCreditCardWorkspace().then(
      (cards) => { if (current) setResponse({ status: "loaded", cards }); },
      () => { if (current) setResponse({ status: "error" }); },
    );
    return () => { current = false; };
  }, [api]);

  if (response.status === "loading") {
    return <p className={shared.card} role="status">Loading credit cards…</p>;
  }
  if (response.status === "error") {
    return (
      <section className={shared.card}>
        <h2 role="alert">The simulated API could not load credit cards.</h2>
        <button className={shared.textbtn} type="button" onClick={restoreSample}>Restore sample data</button>
      </section>
    );
  }
  if (response.cards.length === 0) {
    return <p className={shared.card} role="status">This demo workspace has no credit cards.</p>;
  }
  return <CardWorkspace cards={response.cards} navigate={navigate} />;
}

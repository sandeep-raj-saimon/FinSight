"use client";

import { useEffect, useState } from "react";
import { createDemoApi, type DemoOverview, type DemoScenario, type Transaction } from "../../lib/demo/api";
import { defaultReportingMonth, reportingMonths, summarizeMonth } from "../../lib/demo/workspace-summary";
import styles from "./preview.module.css";

export type WorkspaceView = "overview" | "transactions" | "bank" | "cards";

type Response =
  | { status: "loading" | "error" }
  | { status: "loaded"; data: DemoOverview };

const copy: Record<WorkspaceView, { heading: string; description: string }> = {
  overview: { heading: "Overview", description: "Spending, income and cashflow across your recorded accounts." },
  transactions: { heading: "Transactions", description: "Recorded movements across your sample accounts." },
  bank: { heading: "Bank accounts", description: "Inspect masked accounts and their latest statement balances." },
  cards: { heading: "Credit cards", description: "Review statement balances, due dates and current outstanding." },
};

const moneyFormatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthFormatter = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

function money(minor: number) {
  return moneyFormatter.format(minor / 100).replace(/\.00$/, "");
}

function formatDate(date: string) {
  return dateFormatter.format(new Date(date));
}

function formatMonth(month: string) {
  return monthFormatter.format(new Date(month + "-01"));
}

const directions: Record<Transaction["direction"], string> = {
  inflow: "Bank inflow",
  outflow: "Bank outflow",
  "liability-increase": "Card balance increase",
  "liability-decrease": "Card balance decrease",
};

const methods: Record<Transaction["method"], string> = {
  "bank-transfer": "Bank transfer",
  "credit-card": "Credit card",
  "debit-card": "Debit card",
  upi: "UPI",
  atm: "ATM",
  unknown: "Unknown",
};

const categories = [
  { id: "shopping", label: "Shopping", color: "#376952" },
  { id: "dining", label: "Dining", color: "#72a18a" },
  { id: "groceries", label: "Groceries", color: "#9eba91" },
  { id: undefined, label: "Other", color: "#e1dec8" },
] as const;

function TransactionTable({ data, records }: { data: DemoOverview; records: Transaction[] }) {
  const accounts = new Map([...data.bankAccounts, ...data.creditCards].map(({ id, name, maskedNumber }) =>
    [id, `${name} · ${maskedNumber}`]));
  if (!records.length) return <p className={styles.caption}>No transactions in this period.</p>;

  return (
    <div className={styles.tablewrap} tabIndex={0} role="region" aria-label="Transaction table">
      <table>
        <thead><tr>
          <th scope="col">Description</th><th scope="col">Posted</th><th scope="col">Account</th>
          <th scope="col">Method</th><th scope="col">Direction</th><th scope="col">Amount</th>
        </tr></thead>
        <tbody>
          {records.map(({ id, name, date, accountId, method, direction, amountMinor }) => {
            const negative = direction === "outflow" || direction === "liability-decrease";
            return <tr key={id}>
              <th scope="row">{name}</th><td><time dateTime={date}>{formatDate(date)}</time></td>
              <td>{accounts.get(accountId)}</td><td>{methods[method]}</td>
              <td>{directions[direction]}</td><td>{money(negative ? -amountMinor : amountMinor)}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  );
}

function Metric({ label, value, note, accent }: { label: string; value: string; note: string; accent?: boolean }) {
  return (
    <section className={accent ? `${styles.card} ${styles.metric} ${styles.accent}` : `${styles.card} ${styles.metric}`}>
      <dl><dt>{label}</dt><dd>{value}</dd></dl>
      <small>{note}</small>
    </section>
  );
}

function Overview({ data, navigate }: { data: DemoOverview; navigate: (view: WorkspaceView) => void }) {
  const [month, setMonth] = useState(() => defaultReportingMonth(data));
  const months = reportingMonths(data);
  if (!month) return <p className={styles.card} role="status">No statement or transaction periods are recorded.</p>;
  const selected = summarizeMonth(data, month);
  const trend = months.map((key) => ({ key, spending: summarizeMonth(data, key).spending }));
  const max = Math.max(1, ...trend.map(({ spending }) => spending));
  const segments = categories.map((item) => ({
    ...item,
    amount: selected.purchases.reduce((total, record) =>
      total + (record.category === item.id ? record.amountMinor : 0), 0),
  }));
  let position = 0;
  const gradient = selected.spending
    ? segments.map(({ color, amount }) => {
        const start = position;
        position += amount * 100 / selected.spending;
        return `${color} ${start}% ${position}%`;
      }).join(", ")
    : "#e7efe6 0% 100%";

  const obligations = data.creditCards.flatMap((card) => card.statements
    .filter(({ periodEnd, statementBalanceMinor }) => periodEnd.startsWith(month) && statementBalanceMinor > 0)
    .map((statement) => ({ card, statement })));

  return (
    <>
      <div className={styles.filters}>
        <label>
          <span className={styles.sr}>Reporting month</span>
          <select value={month} onChange={(event) => setMonth(event.currentTarget.value)}>
            {months.map((key) => <option value={key} key={key}>{formatMonth(key)}</option>)}
          </select>
        </label>
      </div>
      <p className={styles.coverage}>{formatMonth(month)} · INR · Recorded sample activity</p>
      <div className={styles.metrics}>
        <Metric label="Recorded spending" value={money(selected.spending)}
          note={`${selected.purchases.length} recorded purchases`} accent />
        <Metric label="Recorded income" value={money(selected.income)}
          note={`${selected.incomeCount} identified income ${selected.incomeCount === 1 ? "entry" : "entries"}`} />
        <Metric label="Net recorded bank cashflow"
          value={selected.bankRecordCount ? money(selected.inflows - selected.outflows) : "Unavailable"}
          note={selected.bankRecordCount ? `${money(selected.inflows)} in · ${money(selected.outflows)} out` : "No bank movements for this month"} />
      </div>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Monthly spending</h2>
          <p className={styles.caption}>Recorded expenses · INR · Coverage varies by month</p>
          <div className={styles.chart}>
            {trend.map(({ key, spending }) => (
              <button className={styles.plotrow} type="button" key={key} aria-pressed={key === month} onClick={() => setMonth(key)}>
                <span>{formatMonth(key)}</span>
                <span className={styles.track} aria-hidden="true"><span style={{ width: `${spending / max * 100}%` }} /></span>
                <strong>{money(spending)}</strong>
              </button>
            ))}
          </div>
        </section>
        <section className={styles.card}>
          <h2>Spending by category</h2>
          <p className={styles.caption}>{formatMonth(month)} · INR</p>
          <div className={styles.split}>
            <div className={styles.donut} style={{ background: `conic-gradient(${gradient})` }} aria-hidden="true">
              <div><strong>{money(selected.spending)}</strong><small>Total</small></div>
            </div>
            <ul className={styles.legend}>
              {segments.map(({ label, amount, color }) => (
                <li key={label}><i style={{ background: color }} aria-hidden="true" /><span>{label}</span><strong>{money(amount)}</strong></li>
              ))}
            </ul>
          </div>
        </section>
      </div>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Spending by payment method</h2>
          {selected.purchases.length ? (
            <ul className={styles.lines}>
              {[...new Set(selected.purchases.map(({ method }) => method))].map((method) => (
                <li key={method}>{methods[method]} · {money(selected.purchases.reduce((sum, row) =>
                  sum + (row.method === method ? row.amountMinor : 0), 0))}</li>
              ))}
            </ul>
          ) : <p className={styles.caption}>No recorded expenses in this month.</p>}
        </section>
        <section className={styles.card}>
          <div className={styles.heading}><h2>Card statement balances</h2>
            <button className={styles.textbtn} type="button" onClick={() => navigate("cards")}>View credit cards</button>
          </div>
          {obligations.length ? (
            <ul className={styles.lines}>{obligations.map(({ card, statement }) => (
              <li key={statement.id}>{card.name} · Statement balance {money(statement.statementBalanceMinor)}
                <br />As issued · Due {formatDate(statement.dueDate)} · Minimum {money(statement.minimumDueMinor)}</li>
            ))}</ul>
          ) : <p className={styles.caption}>No positive statement balance recorded for this month.</p>}
        </section>
      </div>
      <section className={styles.card}>
        <div className={styles.heading}>
          <div><h2>Recent transactions</h2><p className={styles.caption}>{formatMonth(month)} · Recorded entries</p></div>
          <button className={styles.textbtn} type="button" onClick={() => navigate("transactions")}>View transactions</button>
        </div>
        <TransactionTable data={data} records={selected.records.slice(0, 4)} />
      </section>
      {data.loans.length > 0 && (
        <section className={`${styles.card} ${styles.loan}`}>
          <h2>Outstanding loan principal</h2>
          <ul className={styles.lines}>{data.loans.map((loan) => (
            <li key={loan.id}>{loan.name} · {money(loan.outstandingMinor)} as of {formatDate(loan.outstandingAsOf)}</li>
          ))}</ul>
        </section>
      )}
    </>
  );
}

function Records({ view, data, navigate }: { view: WorkspaceView; data: DemoOverview; navigate: (view: WorkspaceView) => void }) {
  if (![data.bankAccounts, data.creditCards, data.loans, data.transactions].some(({ length }) => length)) {
    return <p className={styles.card} role="status">This demo workspace has no financial records.</p>;
  }
  if (view === "overview") return <Overview data={data} navigate={navigate} />;
  if (view === "transactions") {
    const records = [...data.transactions].sort((first, second) => second.date.localeCompare(first.date));
    return <section className={styles.card} aria-label="Recorded transactions"><TransactionTable data={data} records={records} /></section>;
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

export function WorkspaceContent({ view, scenario, navigate, restoreSample }: {
  view: WorkspaceView;
  scenario: DemoScenario;
  navigate: (view: WorkspaceView) => void;
  restoreSample: () => void;
}) {
  return (
    <>
      <div className={styles.intro}>
        <h1>{copy[view].heading}</h1>
        <p>{copy[view].description}</p>
      </div>
      <WorkspaceResponse key={scenario} view={view} scenario={scenario} navigate={navigate} restoreSample={restoreSample} />
    </>
  );
}

function WorkspaceResponse({ view, scenario, navigate, restoreSample }: {
  view: WorkspaceView;
  scenario: DemoScenario;
  navigate: (view: WorkspaceView) => void;
  restoreSample: () => void;
}) {
  const [response, setResponse] = useState<Response>({ status: "loading" });
  useEffect(() => {
    let current = true;
    createDemoApi({ scenario }).getOverview().then(
      (data) => { if (current) setResponse({ status: "loaded", data }); },
      () => { if (current) setResponse({ status: "error" }); },
    );
    return () => { current = false; };
  }, [scenario]);

  if (response.status === "loaded") return <Records view={view} data={response.data} navigate={navigate} />;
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

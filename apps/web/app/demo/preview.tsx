"use client";

import { useEffect, useRef, useState } from "react";
import { createDemoApi, type DemoOverview, type DemoScenario, type TransactionDirection } from "../../lib/demo/api";
import styles from "./preview.module.css";

type Result =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; data: DemoOverview };

const options: { value: DemoScenario; label: string }[] = [
  { value: "success", label: "Sample data" },
  { value: "empty", label: "Empty workspace" },
  { value: "error", label: "Simulated failure" },
];

const directions: Record<TransactionDirection, string> = {
  inflow: "Bank inflow",
  outflow: "Bank outflow",
  "liability-increase": "Card balance increase",
  "liability-decrease": "Card balance decrease",
};

function formatMoney(amountMinor: number, currency: string) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amountMinor / 100);
}

function DemoRecords({ data }: { data: DemoOverview }) {
  const groups = [
    {
      label: "Bank statement balances",
      records: data.bankAccounts.map(({ id, name, maskedNumber, balanceMinor, balanceAsOf, currency }) => ({
        id, name: `${name} ${maskedNumber}`, value: formatMoney(balanceMinor, currency), asOf: balanceAsOf,
      })),
    },
    {
      label: "Card statement balances",
      records: data.creditCards.map(({ id, name, maskedNumber, statementBalanceMinor, currency }) => ({
        id, name: `${name} ${maskedNumber}`, value: formatMoney(statementBalanceMinor, currency), asOf: null,
      })),
    },
    {
      label: "Outstanding loan principal",
      records: data.loans.map(({ id, name, outstandingMinor, outstandingAsOf, currency }) => ({
        id, name, value: formatMoney(outstandingMinor, currency), asOf: outstandingAsOf,
      })),
    },
  ];

  if (groups.every(({ records }) => records.length === 0) && data.transactions.length === 0) {
    return <p className="panel" role="status">This demo workspace has no financial records.</p>;
  }

  const latestTransactions = [...data.transactions]
    .sort((first, second) => second.date.localeCompare(first.date))
    .slice(0, 5);

  return (
    <>
      <div className={styles.grid}>
        {groups.map(({ label, records }) => (
          <section className="panel" key={label}>
            <h2>{label}</h2>
            {records.length === 0 ? <p>No records</p> : (
              <dl className={styles.records}>
                {records.map(({ id, name, value, asOf }) => (
                  <div key={id}>
                    <dt>{name}</dt>
                    <dd>
                      {value}
                      {asOf && <small className={styles.detail}>As of <time dateTime={asOf}>{asOf}</time></small>}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        ))}
      </div>
      <section className="panel">
        <h2>Recent transactions</h2>
        {latestTransactions.length === 0 ? <p>No transactions</p> : (
          <table className={styles.transactions}>
            <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Amount</th></tr></thead>
            <tbody>
              {latestTransactions.map(({ id, date, name, amountMinor, currency, direction }) => {
                const negative = direction === "outflow" || direction === "liability-decrease";
                return (
                  <tr key={id}>
                    <td><time dateTime={date}>{date}</time></td>
                    <td>{name}<small className={styles.detail}>{directions[direction]}</small></td>
                    <td>{formatMoney(negative ? -amountMinor : amountMinor, currency)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

export function DemoPreview() {
  const [scenario, setScenario] = useState<DemoScenario>("success");
  const [result, setResult] = useState<Result>({ status: "loading" });
  const sampleOption = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    createDemoApi({ scenario }).getOverview().then(
      (data) => { if (current) setResult({ status: "loaded", data }); },
      () => { if (current) setResult({ status: "error" }); },
    );
    return () => { current = false; };
  }, [scenario]);

  function selectScenario(next: DemoScenario) {
    if (next === scenario) return;
    setResult({ status: "loading" });
    setScenario(next);
  }

  return (
    <>
      <header className="bar">
        <span className="brand">FinSight</span>
        <span className={styles.badge}>Demo mode</span>
      </header>
      <main className="workspace">
        <h1>Sample financial workspace</h1>
        <p>All financial records are synthetic. This demo uses a simulated API.</p>

        <fieldset className={styles.scenarios}>
          <legend>Response scenario</legend>
          {options.map(({ value, label }) => (
            <label key={value}>
              <input
                type="radio"
                name="scenario"
                value={value}
                checked={scenario === value}
                ref={value === "success" ? sampleOption : undefined}
                onChange={() => selectScenario(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>

        {result.status === "loading" && <p className="panel" role="status">Loading sample financial records…</p>}
        {result.status === "error" && (
          <section className="panel">
            <h2 role="alert">The simulated API could not load the workspace.</h2>
            <button
              className="button secondary"
              type="button"
              onClick={() => {
                selectScenario("success");
                sampleOption.current?.focus();
              }}
            >
              Restore sample data
            </button>
          </section>
        )}
        {result.status === "loaded" && <DemoRecords data={result.data} />}
      </main>
    </>
  );
}

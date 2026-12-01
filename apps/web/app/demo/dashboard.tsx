"use client";

import { useEffect, useRef, useState } from "react";
import type {
  DashboardCategory,
  DashboardFilters,
  DemoApi,
  DemoDashboard,
  Transaction,
} from "../../lib/demo/api";
import type { WorkspaceNavigate } from "./workspace-content";
import { formatDate, formatMonth, methods, money, TransactionTable } from "./workspace-display";
import styles from "./preview.module.css";

const categories: Record<DashboardCategory, { label: string; color: string }> = {
  shopping: { label: "Shopping", color: "#376952" },
  dining: { label: "Dining", color: "#72a18a" },
  groceries: { label: "Groceries", color: "#9eba91" },
  uncategorized: { label: "Uncategorized", color: "#e1dec8" },
};

const coverageLabels: Record<DemoDashboard["coverage"][number]["status"], string> = {
  covered: "Full month",
  partial: "Partial month",
  missing: "No statement",
};

function Metric({ label, value, note, accent }: { label: string; value: string; note: string; accent?: boolean }) {
  return (
    <section className={accent ? `${styles.card} ${styles.metric} ${styles.accent}` : `${styles.card} ${styles.metric}`}>
      <dl><dt>{label}</dt><dd>{value}</dd></dl>
      <small>{note}</small>
    </section>
  );
}

function Coverage({ data, accountNames }: { data: DemoDashboard; accountNames: Map<string, string> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const limited = data.coverage.filter(({ status }) => status !== "covered").length;
  const { purpose, method, category } = data.unresolved;

  return (
    <>
      <div className={styles.coverage}>
        <span>
          {formatMonth(data.month)} · {data.currency} · {
            limited ? `${limited} of ${data.coverage.length} accounts have incomplete statement coverage`
              : `Full statement coverage for ${data.coverage.length === 1 ? "the selected account" : "all selected accounts"}`
          }
          {purpose > 0 && ` · ${purpose} with unresolved purpose`}
          {method > 0 && ` · ${method} with unknown method`}
          {category > 0 && ` · ${category} uncategorized purchases`}
        </span>
        <button className={styles.textbtn} type="button" onClick={() => dialog.current?.showModal()}>View coverage</button>
      </div>
      <dialog className={styles.coverageDialog} ref={dialog} aria-labelledby="dashboard-coverage-title">
        <header className={styles.heading}>
          <h2 id="dashboard-coverage-title">Statement coverage</h2>
          <form method="dialog"><button type="submit" className={styles.filterButton} autoFocus>Close</button></form>
        </header>
        <p className={styles.caption}>
          {formatMonth(data.month)} · Statement coverage uses the selected accounts and month.
          Payment-method and category filters affect only the transaction results.
        </p>
        <ul className={styles.coverageList}>
          {data.coverage.map(({ accountId, status, statements }) => (
            <li key={accountId}>
              <strong>{accountNames.get(accountId)}</strong> · {coverageLabels[status]}
              {statements.map(({ id, periodStart, periodEnd }) => (
                <p key={id} className={styles.caption}>{formatDate(periodStart)} to {formatDate(periodEnd)}</p>
              ))}
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}

function Filters({ data, filters, onChange }: {
  data: DemoDashboard;
  filters: DashboardFilters;
  onChange: (filters: DashboardFilters) => void;
}) {
  const monthControl = useRef<HTMLSelectElement>(null);
  const narrowed = filters.accountId || filters.method || filters.category;

  return (
    <div className={styles.filters}>
      <label>
        <span className={styles.sr}>Reporting month</span>
        <select ref={monthControl} value={filters.month ?? data.month}
          onChange={(event) => onChange({ ...filters, month: event.currentTarget.value })}>
          {data.months.map((month) => <option value={month} key={month}>{formatMonth(month)}</option>)}
        </select>
      </label>
      <label>
        <span className={styles.sr}>Dashboard account</span>
        <select value={filters.accountId ?? ""} onChange={(event) =>
          onChange({ ...filters, accountId: event.currentTarget.value || undefined })}>
          <option value="">All accounts</option>
          {data.accounts.map(({ id, name, maskedNumber }) => (
            <option key={id} value={id}>{name} · {maskedNumber}</option>
          ))}
        </select>
      </label>
      <label>
        <span className={styles.sr}>Dashboard payment method</span>
        <select value={filters.method ?? ""} onChange={(event) =>
          onChange({ ...filters, method: event.currentTarget.value as Transaction["method"] || undefined })}>
          <option value="">All payment methods</option>
          {data.methods.map((method) => <option key={method} value={method}>{methods[method]}</option>)}
        </select>
      </label>
      <label>
        <span className={styles.sr}>Dashboard category</span>
        <select value={filters.category ?? ""} onChange={(event) =>
          onChange({ ...filters, category: event.currentTarget.value as DashboardCategory || undefined })}>
          <option value="">All categories</option>
          {data.categories.map((category) => <option key={category} value={category}>{categories[category].label}</option>)}
        </select>
      </label>
      {narrowed && <button className={styles.filterButton} type="button" onClick={() => {
        onChange({ month: filters.month });
        monthControl.current?.focus();
      }}>Clear filters</button>}
    </div>
  );
}

function SpendingCharts({ data, filters, onChange }: {
  data: DemoDashboard;
  filters: DashboardFilters;
  onChange: (filters: DashboardFilters) => void;
}) {
  const largest = Math.max(1, ...data.trend.map(({ spending }) => spending));
  const spending = data.metrics.spending;
  let position = 0;
  const gradient = spending ? data.byCategory.map(({ category, amountMinor }) => {
    const start = position;
    position += amountMinor * 100 / spending;
    return `${categories[category].color} ${start}% ${position}%`;
  }).join(", ") : "#e7efe6 0% 100%";

  return (
    <div className={styles.grid}>
      <section className={styles.card}>
        <h2>Monthly spending</h2>
        <p className={styles.caption}>Recorded expenses · INR · Coverage varies by month</p>
        <div className={styles.chart}>
          {data.trend.map(({ month, spending: total }) => (
            <button className={styles.plotrow} type="button" key={month} aria-pressed={month === data.month}
              onClick={() => onChange({ ...filters, month })}>
              <span>{formatMonth(month)}</span>
              <span className={styles.track} aria-hidden="true"><span style={{ width: `${total / largest * 100}%` }} /></span>
              <strong>{money(total)}</strong>
            </button>
          ))}
        </div>
      </section>
      <section className={styles.card}>
        <h2>Spending by category</h2>
        <p className={styles.caption}>{formatMonth(data.month)} · INR</p>
        <div className={styles.split}>
          <div className={styles.donut} style={{ background: `conic-gradient(${gradient})` }} aria-hidden="true">
            <div><strong>{money(spending)}</strong><small>Total</small></div>
          </div>
          <ul className={styles.legend}>
            {data.byCategory.map(({ category, amountMinor }) => (
              <li key={category}>
                <button type="button" aria-pressed={filters.category === category} onClick={() =>
                  onChange({ ...filters, category: filters.category === category ? undefined : category })}>
                  <i style={{ background: categories[category].color }} aria-hidden="true" />
                  <span>{categories[category].label}</span><strong>{money(amountMinor)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function DashboardResults({ data, filters, onChange, navigate, appliedFilters }: {
  data: DemoDashboard;
  filters: DashboardFilters;
  onChange: (filters: DashboardFilters) => void;
  navigate: WorkspaceNavigate;
  appliedFilters: DashboardFilters;
}) {
  const metrics = data.metrics;
  const month = formatMonth(data.month);
  const accountNames = new Map(data.accounts.map(({ id, name, maskedNumber }) => [id, `${name} · ${maskedNumber}`]));

  return (
    <>
      <Coverage data={data} accountNames={accountNames} />
      {data.records.length === 0 && <p className={styles.emptyResult} role="status">No transactions match these filters.</p>}
      <div className={styles.metrics}>
        <Metric label="Recorded spending" value={money(metrics.spending)} accent
          note={`${metrics.purchaseCount} recorded ${metrics.purchaseCount === 1 ? "purchase" : "purchases"}`} />
        <Metric label="Recorded income" value={money(metrics.income)}
          note={`${metrics.incomeCount} identified income ${metrics.incomeCount === 1 ? "entry" : "entries"}`} />
        <Metric label="Net recorded bank cashflow"
          value={metrics.bankRecordCount ? money(metrics.inflows - metrics.outflows) : "Unavailable"}
          note={metrics.bankRecordCount ? `${money(metrics.inflows)} in · ${money(metrics.outflows)} out`
            : "No bank movements match these filters"} />
      </div>
      <SpendingCharts data={data} filters={filters} onChange={onChange} />
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Spending by payment method</h2>
          {data.byMethod.length ? <ul className={styles.lines}>{data.byMethod.map(({ method, amountMinor }) => (
            <li key={method}>
              <button type="button" className={styles.textbtn} aria-pressed={filters.method === method}
                onClick={() => onChange({ ...filters, method: filters.method === method ? undefined : method })}>
                {methods[method]}
              </button> · {money(amountMinor)}
            </li>
          ))}</ul> : <p className={styles.caption}>No recorded expenses by payment method.</p>}
        </section>
        <section className={styles.card}>
          <h2>Spending by account</h2>
          {data.byAccount.length ? <ul className={styles.lines}>{data.byAccount.map(({ accountId, amountMinor }) => (
            <li key={accountId}>
              <button type="button" className={styles.textbtn} aria-pressed={filters.accountId === accountId}
                onClick={() => onChange({ ...filters, accountId: filters.accountId === accountId ? undefined : accountId })}>
                {accountNames.get(accountId)}
              </button> · {money(amountMinor)}
            </li>
          ))}</ul> : <p className={styles.caption}>No recorded expenses by account.</p>}
        </section>
      </div>
      <div className={styles.grid}>
        <section className={styles.card}>
          <div className={styles.heading}><h2>Card statement balances</h2>
            <button className={styles.textbtn} type="button" onClick={() => navigate("cards")}>View credit cards</button>
          </div>
          {data.obligations.length ? <ul className={styles.lines}>{data.obligations.map(({ accountId, statement }) => (
            <li key={statement.id}>{accountNames.get(accountId)} · Statement balance {money(statement.statementBalanceMinor)}
              <br />As issued · Due {formatDate(statement.dueDate)} · Minimum {money(statement.minimumDueMinor)}</li>
          ))}</ul> : <p className={styles.caption}>No positive statement balance for these accounts and month.</p>}
        </section>
        {data.loans.length > 0 && !filters.accountId && !filters.method && !filters.category && (
          <section className={styles.card}>
            <h2>Outstanding loan principal</h2>
            <ul className={styles.lines}>{data.loans.map((loan) => (
              <li key={loan.id}>{loan.name} · {money(loan.outstandingMinor)} as of {formatDate(loan.outstandingAsOf)}</li>
            ))}</ul>
          </section>
        )}
      </div>
      <section className={styles.card}>
        <div className={styles.heading}>
          <div><h2>Recent transactions</h2><p className={styles.caption}>{month} · Recorded entries</p></div>
          <button className={styles.textbtn} type="button" onClick={() => navigate("transactions", { ...appliedFilters, month: data.month })}>View transactions</button>
        </div>
        <TransactionTable accounts={data.accounts} records={data.records.slice(0, 4)}
          onRecord={(id) => navigate("transactions", { ...appliedFilters, month: data.month }, id)} />
      </section>
    </>
  );
}

export function Dashboard({ api, navigate, restoreSample }: {
  api: DemoApi;
  navigate: WorkspaceNavigate;
  restoreSample: () => void;
}) {
  const [filters, setFilters] = useState<DashboardFilters>({});
  const [result, setResult] = useState<{ filters: DashboardFilters; data: DemoDashboard }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    api.getDashboard(filters).then(
      (data) => { if (current) setResult({ filters, data }); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [filters, api]);

  if (failed) {
    return <section className={styles.card} aria-label="Demo API error">
      <h2 role="alert">The simulated API could not load the workspace.</h2>
      <button className={styles.textbtn} type="button" onClick={restoreSample}>Restore sample data</button>
    </section>;
  }
  if (!result) return <p className={styles.card} role="status">Loading sample financial records…</p>;
  if (!result.data.month) return <p className={styles.card} role="status">This demo workspace has no financial records.</p>;

  const updating = result.filters !== filters;
  return (
    <>
      <Filters data={result.data} filters={filters} onChange={setFilters} />
      <p className={updating ? styles.caption : styles.sr} role="status">
        {updating ? "Updating dashboard…" : `Dashboard updated for ${formatMonth(result.data.month)}.`}
      </p>
      <div aria-busy={updating}>
        <DashboardResults data={result.data} filters={filters} appliedFilters={result.filters}
          onChange={setFilters} navigate={navigate} />
      </div>
    </>
  );
}

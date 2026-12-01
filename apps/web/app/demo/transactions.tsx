"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type {
  DashboardCategory,
  DemoApi,
  DemoTransactionDetail,
  DemoTransactionPage,
  TransactionFilters,
} from "../../lib/demo/api";
import {
  categoryLabels,
  directions,
  formatDate,
  formatMonth,
  methods,
  money,
  purposes,
  transactionAmount,
  TransactionTable,
} from "./workspace-display";
import shared from "./preview.module.css";
import styles from "./transactions.module.css";

type Selection = { id: string; trigger?: HTMLButtonElement };

type ListResponse =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; page: DemoTransactionPage; filters: TransactionFilters; refresh: number };

type DetailResponse =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; detail: DemoTransactionDetail };

const correctionCategories = Object.keys(categoryLabels) as DashboardCategory[];

function FilterSelect<Value extends string>({ label, all, value, choices, onChange }: {
  label: string;
  all: string;
  value?: Value;
  choices: { value: Value; label: string }[];
  onChange: (value: Value | undefined) => void;
}) {
  return (
    <label>
      <span className={shared.sr}>{label}</span>
      <select value={value ?? ""} onChange={(event) => onChange((event.target.value || undefined) as Value | undefined)}>
        <option value="">{all}</option>
        {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    </label>
  );
}

function StatementSource({ detail }: { detail: DemoTransactionDetail }) {
  const { transaction, account, statement } = detail;
  const source = transaction.source;

  return (
    <div className={styles.evidence}>
      <h3>{source.kind === "statement" ? "Sample statement excerpt" : "Sample account activity"}</h3>
      <p className={shared.caption}>
        {source.kind === "statement"
          ? `Statement ${source.statementId} · page ${source.page}, row ${source.row}`
          : `Activity reference ${source.reference}`}
      </p>
      {statement && (
        <p className={shared.caption}>{formatDate(statement.periodStart)} to {formatDate(statement.periodEnd)}</p>
      )}
      <dl className={styles.details}>
        <dt>Account</dt><dd>{account.name} · {account.maskedNumber}</dd>
        <dt>Posted</dt><dd><time dateTime={transaction.date}>{formatDate(transaction.date)}</time></dd>
        <dt>Entry</dt><dd>{transaction.name}</dd>
        <dt>Amount</dt><dd>{transactionAmount(transaction)}</dd>
      </dl>
    </div>
  );
}

function TransactionDialog({ api, id, onClose, onChanged }: {
  api: DemoApi;
  id: string;
  onClose: (correctionStarted: boolean) => void;
  onChanged: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const requestFocus = useRef(false);
  const correctionStarted = useRef(false);
  const titleId = useId();
  const [response, setResponse] = useState<DetailResponse>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [showSource, setShowSource] = useState(false);
  const [category, setCategory] = useState<DashboardCategory>("uncategorized");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    closeButton.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let current = true;
    api.getTransactionDetail(id).then(
      (detail) => {
        if (!current) return;
        setCategory(detail.transaction.category ?? "uncategorized");
        setResponse({ status: "loaded", detail });
      },
      () => { if (current) setResponse({ status: "error" }); },
    );
    return () => { current = false; };
  }, [api, attempt, id]);

  useEffect(() => {
    if (!requestFocus.current) return;
    requestFocus.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [showSource]);

  function switchSource(next: boolean) {
    requestFocus.current = true;
    setShowSource(next);
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (response.status !== "loaded" || saveStatus === "saving" ||
      category === (response.detail.transaction.category ?? "uncategorized")) return;
    correctionStarted.current = true;
    setSaveStatus("saving");
    try {
      const detail = await api.updateTransactionCategory(id, category);
      onChanged();
      if (dialog.current?.open) {
        setResponse({ status: "loaded", detail });
        setSaveStatus("saved");
      }
    } catch {
      if (dialog.current?.open) setSaveStatus("error");
    }
  }

  const detail = response.status === "loaded" ? response.detail : undefined;
  const transaction = detail?.transaction;
  const selectedCategory = transaction?.category ?? "uncategorized";

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={() => onClose(correctionStarted.current)}>
      <div className={styles.dialogHeader}>
        <h2 id={titleId} ref={heading} tabIndex={-1}>
          {showSource ? "Transaction source" : transaction?.name ?? "Transaction details"}
        </h2>
        <form method="dialog"><button ref={closeButton} className={styles.button} type="submit">Close</button></form>
      </div>
      {response.status === "loading" && <p role="status">Loading transaction details…</p>}
      {response.status === "error" && (
        <div>
          <p role="alert">The simulated API could not load this transaction.</p>
          <button className={styles.button} type="button" onClick={() => {
            setResponse({ status: "loading" });
            setAttempt(attempt + 1);
            heading.current?.focus({ preventScroll: true });
          }}>Retry details</button>
        </div>
      )}
      {detail && transaction && (showSource ? (
        <>
          <StatementSource detail={detail} />
          {detail.revisions.length > 0 && <p className={shared.caption}>
            Initial demo classification: {categoryLabels[detail.revisions[0].from]}
          </p>}
          <button type="button" className={shared.textbtn} onClick={() => switchSource(false)}>Back to transaction</button>
        </>
      ) : (
        <>
          <p className={shared.caption}>
            <time dateTime={transaction.date}>{formatDate(transaction.date)}</time> · {detail.account.name} · {detail.account.maskedNumber}
          </p>
          <dl className={styles.details}>
            <dt>Amount</dt><dd>{transactionAmount(transaction)}</dd>
            <dt>Direction</dt><dd>{directions[transaction.direction]}</dd>
            <dt>Payment method</dt><dd>{methods[transaction.method]}</dd>
            <dt>Purpose</dt><dd>{purposes[transaction.purpose]}</dd>
            {transaction.purpose === "expense" && <><dt>Category</dt><dd>{categoryLabels[selectedCategory]}</dd></>}
          </dl>
          <section className={styles.evidence} aria-labelledby={titleId + "-evidence"}>
            <h3 id={titleId + "-evidence"}>Source evidence</h3>
            {transaction.source.kind === "statement" ? (
              <>
                <p>Statement page {transaction.source.page}, row {transaction.source.row}</p>
                {detail.statement
                  ? <button type="button" className={shared.textbtn} onClick={() => switchSource(true)}>View sample statement excerpt</button>
                  : <p className={shared.caption}>Statement details are unavailable for this entry.</p>}
              </>
            ) : (
              <>
                <p>This entry comes from sample account activity. A statement page is unavailable.</p>
                <button type="button" className={shared.textbtn} onClick={() => switchSource(true)}>View sample activity</button>
              </>
            )}
          </section>
          {detail.bankReview && <section className={styles.correction} aria-labelledby={titleId + "-statement-review"}>
            <h3 id={titleId + "-statement-review"}>Sample statement review</h3>
            <dl className={styles.details}>
              <dt>Extracted amount</dt><dd>{money(detail.bankReview.proposedAmountMinor)}</dd>
              <dt>Verified source amount</dt><dd>{money(detail.bankReview.sourceAmountMinor)}</dd>
              <dt>Extracted category</dt><dd>{categoryLabels[detail.bankReview.proposedCategory]}</dd>
              <dt>Accepted category</dt><dd>{categoryLabels[detail.bankReview.acceptedCategory]}</dd>
            </dl>
          </section>}
          {transaction.purpose === "expense" && (
            <>
              <form className={styles.correction} onSubmit={saveCategory}>
                <h3>Correct category</h3>
                <p className={shared.caption}>The correction applies to this demo session.</p>
                <div className={styles.actions}>
                  <label htmlFor={titleId + "-category"}>New category</label>
                  <select className={styles.select} id={titleId + "-category"} value={category}
                    disabled={saveStatus === "saving"} onChange={(event) => {
                      setCategory(event.target.value as DashboardCategory);
                      setSaveStatus("idle");
                    }}>
                    {correctionCategories.map((value) => <option key={value} value={value}>{categoryLabels[value]}</option>)}
                  </select>
                  <button className={styles.button} type="submit"
                    aria-disabled={category === selectedCategory || saveStatus === "saving"}>
                    {saveStatus === "saving" ? "Saving…" : "Save category"}
                  </button>
                </div>
                {saveStatus === "error" && <p role="alert">The category could not be saved. Try again.</p>}
                {saveStatus === "saved" && <p role="status">Demo category saved.</p>}
              </form>
              {detail.revisions.length > 0 && (
                <section className={styles.correction} aria-labelledby={titleId + "-history"}>
                  <h3 id={titleId + "-history"}>Correction history</h3>
                  <ol>
                    {detail.revisions.map(({ from, to }, index) => (
                      <li key={index}>{categoryLabels[from]} to {categoryLabels[to]}</li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          )}
        </>
      ))}
    </dialog>
  );
}

export function Transactions({ api, initialFilters, initialRecordId, restoreSample }: {
  api: DemoApi;
  initialFilters: TransactionFilters;
  initialRecordId?: string;
  restoreSample: () => void;
}) {
  const search = useRef<HTMLInputElement>(null);
  const focusAfterClose = useRef<HTMLButtonElement | null | undefined>(undefined);
  const [filters, setFilters] = useState(initialFilters);
  const [selection, setSelection] = useState<Selection | undefined>(() =>
    initialRecordId ? { id: initialRecordId } : undefined);
  const [result, setResult] = useState<ListResponse>({ status: "loading" });
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let current = true;
    api.getTransactionPage(filters).then(
      (page) => { if (current) setResult({ status: "loaded", page, filters, refresh }); },
      () => { if (current) setResult({ status: "error" }); },
    );
    return () => { current = false; };
  }, [api, filters, refresh]);

  function changeFilters(query: Partial<TransactionFilters>) {
    setFilters((current) => ({ ...current, ...query, page: 1 }));
  }

  useEffect(() => {
    if (selection || focusAfterClose.current === undefined) return;
    const trigger = focusAfterClose.current;
    focusAfterClose.current = undefined;
    const nextFocus = trigger?.isConnected ? trigger : search.current;
    nextFocus?.focus({ preventScroll: true });
  }, [selection]);

  function closeDetails(correctionStarted: boolean) {
    focusAfterClose.current = correctionStarted && filters.category ? null : selection?.trigger ?? null;
    setSelection(undefined);
  }

  const activeDialog = selection && (
    <TransactionDialog key={selection.id} api={api} id={selection.id} onClose={closeDetails}
      onChanged={() => setRefresh((current) => current + 1)} />
  );

  if (result.status === "loading") {
    return <><p className={shared.card} role="status">Loading transactions…</p>{activeDialog}</>;
  }
  if (result.status === "error") {
    return (
      <div className={shared.card}>
        <h2 role="alert">The simulated API could not load transactions.</h2>
        <button type="button" className={shared.textbtn} onClick={restoreSample}>Restore sample data</button>
        {activeDialog}
      </div>
    );
  }

  const page = result.page;
  const pending = result.filters !== filters || result.refresh !== refresh;
  const first = (page.page - 1) * 6 + 1;
  const last = first + page.records.length - 1;

  function changePage(delta: number) {
    if (pending) return;
    const next = page.page + delta;
    if (next >= 1 && next <= page.pageCount) setFilters({ ...filters, page: next });
  }

  return (
    <>
      {page.workspaceEmpty ? (
        <p className={shared.card} role="status">This demo workspace has no transactions.</p>
      ) : (
        <section className={shared.card} aria-label="Recorded transactions">
          <div className={`${shared.filters} ${styles.filters}`}>
            <label>
              <span className={shared.sr}>Search merchants</span>
              <input ref={search} type="search" placeholder="Search merchants" value={filters.search ?? ""}
                onChange={(event) => changeFilters({ search: event.target.value })} />
            </label>
            <FilterSelect label="Transaction month" all="All months" value={filters.month} onChange={(month) => changeFilters({ month })}
              choices={page.months.map((value) => ({ value, label: formatMonth(value) }))} />
            <FilterSelect label="Transaction account" all="All accounts" value={filters.accountId}
              onChange={(accountId) => changeFilters({ accountId })}
              choices={page.accounts.map(({ id, name, maskedNumber }) => ({ value: id, label: `${name} · ${maskedNumber}` }))} />
            <FilterSelect label="Transaction payment method" all="All payment methods" value={filters.method}
              onChange={(method) => changeFilters({ method })}
              choices={page.methods.map((value) => ({ value, label: methods[value] }))} />
            <FilterSelect label="Transaction category" all="All categories" value={filters.category}
              onChange={(category) => changeFilters({ category })}
              choices={page.categories.map((value) => ({ value, label: categoryLabels[value] }))} />
            <FilterSelect label="Transaction purpose" all="All purposes" value={filters.purpose}
              onChange={(purpose) => changeFilters({ purpose })}
              choices={page.purposes.map((value) => ({ value, label: purposes[value] }))} />
            {(filters.search || filters.month || filters.accountId || filters.method || filters.category || filters.purpose) && (
              <button type="button" className={styles.button} onClick={() => {
                setFilters({});
                search.current?.focus();
              }}>Clear filters</button>
            )}
          </div>
          <p className={styles.summary} role="status">
            {pending ? "Updating transactions…" : page.total ? `Showing ${first}–${last} of ${page.total} transactions`
              : "No transactions match these filters."}
          </p>
          <div aria-busy={pending}>
            {page.records.length > 0 && (
              <TransactionTable accounts={page.accounts} records={page.records} showClassification recordActionsPending={pending}
                onRecord={(id, trigger) => setSelection({ id, trigger })} />
            )}
            {(page.pageCount > 1 || pending) && (
              <nav className={styles.pagination} aria-label="Transaction pages">
                <button type="button" className={styles.button} aria-disabled={pending || page.page <= 1}
                  onClick={() => changePage(-1)}>Previous</button>
                <span>Page {page.page} of {page.pageCount}</span>
                <button type="button" className={styles.button} aria-disabled={pending || page.page >= page.pageCount}
                  onClick={() => changePage(1)}>Next</button>
              </nav>
            )}
          </div>
        </section>
      )}
      {activeDialog}
    </>
  );
}

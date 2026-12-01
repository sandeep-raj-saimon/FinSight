"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  DemoBankReviewError,
  type DashboardCategory,
  type DemoApi,
  type DemoBankAccount,
  type DemoBankStatement,
} from "../../lib/demo/api";
import type { WorkspaceNavigate } from "./workspace-content";
import { categoryLabels, directions, formatDate, methods, money, purposes, TransactionTable } from "./workspace-display";
import shared from "./preview.module.css";
import styles from "./bank-accounts.module.css";

type AcceptedStatement = Extract<DemoBankStatement, { status: "accepted" }>;
type ReviewStatement = Extract<DemoBankStatement, { status: "needs-review" }>;
type ReviewResult = Awaited<ReturnType<DemoApi["reviewBankStatement"]>>;
type Selection = { accountId: string; statementId: string; trigger: HTMLButtonElement };

const statusLabels: Record<DemoBankStatement["status"], string> = {
  accepted: "Accepted",
  processing: "Processing",
  "needs-review": "Needs review",
};

const categoryOptions = Object.entries(categoryLabels);

function StatementPeriod({ statement, currency }: {
  statement: DemoBankStatement;
  currency: DemoBankAccount["currency"];
}) {
  return (
    <p className={shared.caption}>
      <time dateTime={statement.periodStart}>{formatDate(statement.periodStart)}</time>
      {" to "}
      <time dateTime={statement.periodEnd}>{formatDate(statement.periodEnd)}</time>
      {" · "}{currency}
    </p>
  );
}

function StatementBalances({ statement }: { statement: AcceptedStatement }) {
  const { openingBalanceMinor, closingBalanceMinor } = statement;
  if (openingBalanceMinor === undefined && closingBalanceMinor === undefined) {
    return <p className={shared.caption}>No balances were reported for this statement.</p>;
  }

  return (
    <dl className={styles.balances}>
      {openingBalanceMinor !== undefined && (
        <div><dt>Opening balance</dt><dd>{money(openingBalanceMinor)}</dd></div>
      )}
      {closingBalanceMinor !== undefined && (
        <div><dt>Closing balance</dt><dd>{money(closingBalanceMinor)}</dd></div>
      )}
    </dl>
  );
}

function ReviewForm({ statement, api, onAccepted }: {
  statement: ReviewStatement;
  api: DemoApi;
  onAccepted: (accepted: ReviewResult) => void;
}) {
  const { candidate } = statement;
  const amountInput = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const errorId = useId();
  const [amount, setAmount] = useState((candidate.proposedAmountMinor / 100).toFixed(2));
  const [category, setCategory] = useState(candidate.category);
  const [error, setError] = useState("");
  const [amountInvalid, setAmountInvalid] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (amountInvalid && !pending) amountInput.current?.focus();
  }, [amountInvalid, pending]);

  function amountError(message: string) {
    setError(message);
    setAmountInvalid(true);
    amountInput.current?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const raw = amount.trim();
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) {
      amountError("Enter a positive amount with up to two decimal places.");
      return;
    }
    const [whole, fraction = ""] = raw.split(".");
    const amountMinor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    if (amountMinor <= 0) {
      amountError("Enter a positive amount with up to two decimal places.");
      return;
    }

    setError("");
    setAmountInvalid(false);
    submitting.current = true;
    setPending(true);
    try {
      onAccepted(await api.reviewBankStatement(statement.id, { amountMinor, category }));
    } catch (cause) {
      if (cause instanceof DemoBankReviewError) {
        if (cause.code === "SOURCE_MISMATCH" || cause.code === "INVALID_AMOUNT") {
          amountError(cause.message);
        } else {
          setError(cause.message);
        }
      } else {
        setError("The simulated API could not save the review. Try again.");
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <div className={styles.evidence}>
        <h3>Sample source excerpt</h3>
        <p>
          Page {candidate.page}, row {candidate.row} ·{" "}
          <time dateTime={candidate.date}>{formatDate(candidate.date)}</time>
        </p>
        <p>{candidate.name} · {methods[candidate.method]} · {directions[candidate.direction]} · {purposes[candidate.purpose]}</p>
        <p><strong>Source amount {money(candidate.sourceAmountMinor)}</strong></p>
      </div>
      <p>The extracted amount was <strong>{money(candidate.proposedAmountMinor)}</strong>. Compare it with the source above.</p>
      <form className={styles.reviewForm} onSubmit={submit} noValidate>
        <label>
          Amount (INR)
          <input
            autoComplete="off"
            ref={amountInput}
            inputMode="decimal"
            value={amount}
            required
            aria-invalid={amountInvalid}
            aria-describedby={error ? errorId : undefined}
            disabled={pending}
            onChange={(event) => {
              setAmount(event.currentTarget.value);
              setError("");
              setAmountInvalid(false);
            }}
          />
        </label>
        <label>
          Category
          <select
            value={category}
            disabled={pending}
            onChange={(event) => setCategory(event.currentTarget.value as DashboardCategory)}
          >
            {categoryOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        <div>
          <button className={styles.primary} type="submit" aria-disabled={pending}>
            {pending ? "Saving review…" : "Save reviewed transaction"}
          </button>
        </div>
        {error && <p className={styles.error} role="alert" id={errorId}>{error}</p>}
      </form>
    </>
  );
}

function StatementDialog({ account, statement, api, navigate, onAccepted, onDismiss }: {
  account: DemoBankAccount;
  statement: DemoBankStatement;
  api: DemoApi;
  navigate: WorkspaceNavigate;
  onAccepted: () => void;
  onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [accepted, setAccepted] = useState<ReviewResult>();
  const status = accepted ? "accepted" : statement.status;
  const priorStatus = useRef(status);

  useEffect(() => {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    close.current?.focus();
  }, []);

  useEffect(() => {
    if (priorStatus.current === "needs-review" && status === "accepted") {
      heading.current?.focus({ preventScroll: true });
    }
    priorStatus.current = status;
  }, [status]);

  function openTransaction(recordId: string, month: string) {
    dialog.current?.close();
    navigate("transactions", { accountId: account.id, month }, recordId);
  }

  return (
    <dialog className={styles.dialog} ref={dialog} aria-labelledby={titleId} onClose={onDismiss}>
      <header className={styles.dialogHeader}>
        <h2 id={titleId} tabIndex={-1} ref={heading}>{statement.name}</h2>
        <form method="dialog"><button ref={close} type="submit" className={shared.filterButton}>Close</button></form>
      </header>
      <StatementPeriod statement={statement} currency={account.currency} />
      <p className={styles.dialogStatus}>
        <span className={styles.status} data-status={status}>
          {statusLabels[status]}
        </span>
      </p>
      {accepted && (
        <div className={styles.evidence}>
          <p role="status">Reviewed transaction accepted into this demo workspace.</p>
          <button className={shared.textbtn} type="button" onClick={() =>
            openTransaction(accepted.transactionId, accepted.month)}>
            View accepted transaction
          </button>
        </div>
      )}
      {!accepted && statement.status === "needs-review" && (
        <ReviewForm statement={statement} api={api} onAccepted={(result) => {
          setAccepted(result);
          onAccepted();
        }} />
      )}
      {statement.status === "processing" && (
        <p>This sample shows the processing state. No accepted balances or transactions are available for this statement.</p>
      )}
      {statement.status === "accepted" && (
        <>
          <StatementBalances statement={statement} />
          <h3>Accepted transactions</h3>
          <TransactionTable
            accounts={[account]}
            records={statement.records}
            showClassification
            onRecord={(id) => {
              const record = statement.records.find((entry) => entry.id === id);
              if (record) openTransaction(id, record.date.slice(0, 7));
            }}
          />
        </>
      )}
    </dialog>
  );
}

export function BankAccounts({ api, navigate, restoreSample }: {
  api: DemoApi;
  navigate: WorkspaceNavigate;
  restoreSample: () => void;
}) {
  const [accounts, setAccounts] = useState<DemoBankAccount[]>();
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [selection, setSelection] = useState<Selection>();
  const focusAfterClose = useRef<HTMLButtonElement | undefined>(undefined);

  useEffect(() => {
    let current = true;
    api.getBankWorkspace().then(
      (workspace) => {
        if (!current) return;
        setAccounts(workspace);
        setFailed(false);
      },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [api, refresh]);

  useEffect(() => {
    if (selection || !focusAfterClose.current) return;
    const trigger = focusAfterClose.current;
    focusAfterClose.current = undefined;
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
  }, [selection]);

  if (!accounts) {
    return failed ? (
      <section className={shared.card}>
        <h2 role="alert">The simulated API could not load bank accounts.</h2>
        <button className={shared.textbtn} type="button" onClick={restoreSample}>Restore sample data</button>
      </section>
    ) : <p className={shared.card} role="status">Loading bank accounts…</p>;
  }

  if (!accounts.length) {
    return <p className={shared.card} role="status">This demo workspace has no bank accounts.</p>;
  }

  const account = accounts.find(({ id }) => id === selection?.accountId);
  const statement = account?.statements.find(({ id }) => id === selection?.statementId);

  return (
    <div className={styles.accounts}>
      {failed && (
        <section className={shared.card}>
          <h2 role="alert">The latest statement statuses could not be loaded.</h2>
          <button className={shared.textbtn} type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button>
        </section>
      )}
      {accounts.map((item) => {
        const statements = [...item.statements].sort((first, second) => second.periodEnd.localeCompare(first.periodEnd));
        const newestWithBalances = statements.find((entry): entry is AcceptedStatement =>
          entry.status === "accepted" && (entry.closingBalanceMinor !== undefined || entry.openingBalanceMinor !== undefined));
        return (
          <section className={shared.card} key={item.id}>
            <header className={styles.accountHeader}>
              <div>
                <h2>{item.name} · {item.maskedNumber}</h2>
                <p className={shared.caption}>{item.kind === "current" ? "Current account" : "Savings account"}</p>
              </div>
              <button className={shared.textbtn} type="button" aria-label={`View transactions for ${item.name}`}
                onClick={() => navigate("transactions", { accountId: item.id })}>
                View transactions
              </button>
            </header>
            {newestWithBalances ? (
              <div className={styles.balanceSummary}>
                <h3>Latest reported statement balances</h3>
                <StatementPeriod statement={newestWithBalances} currency={item.currency} />
                <StatementBalances statement={newestWithBalances} />
              </div>
            ) : <p className={shared.caption}>No accepted statement balances are available.</p>}
            <h3>Statements</h3>
            {statements.length > 0 ? (
              <ul className={styles.statementList}>
                {statements.map((entry) => (
                  <li key={entry.id}>
                    <div>
                      <button className={shared.textbtn} type="button" aria-haspopup="dialog" onClick={(event) =>
                        setSelection({ accountId: item.id, statementId: entry.id, trigger: event.currentTarget })}>
                        {entry.name}
                      </button>
                      <StatementPeriod statement={entry} currency={item.currency} />
                    </div>
                    <span className={styles.status} data-status={entry.status}>{statusLabels[entry.status]}</span>
                  </li>
                ))}
              </ul>
            ) : <p className={shared.caption}>No statements for this account.</p>}
          </section>
        );
      })}
      {selection && account && statement && (
        <StatementDialog key={statement.id} account={account} statement={statement} api={api} navigate={navigate}
          onAccepted={() => setRefresh((value) => value + 1)}
          onDismiss={() => {
            focusAfterClose.current = selection.trigger;
            setSelection(undefined);
          }} />
      )}
    </div>
  );
}

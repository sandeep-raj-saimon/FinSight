import type { DashboardCategory, Transaction } from "../../lib/demo/api";
import styles from "./preview.module.css";

const moneyFormatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthFormatter = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function money(minor: number) {
  return moneyFormatter.format(minor / 100).replace(/\.00$/, "");
}

export function formatDate(date: string) {
  return dateFormatter.format(new Date(date));
}

export function formatMonth(month: string) {
  return monthFormatter.format(new Date(month + "-01"));
}

export const directions: Record<Transaction["direction"], string> = {
  inflow: "Bank inflow",
  outflow: "Bank outflow",
  "liability-increase": "Card balance increase",
  "liability-decrease": "Card balance decrease",
};

export const methods: Record<Transaction["method"], string> = {
  "bank-transfer": "Bank transfer",
  "credit-card": "Credit card",
  "debit-card": "Debit card",
  upi: "UPI",
  atm: "ATM",
  unknown: "Unknown",
};

export const purposes: Record<Transaction["purpose"], string> = {
  expense: "Expense",
  income: "Income",
  "liability-repayment": "Liability repayment",
  "cash-withdrawal": "Cash withdrawal",
  unknown: "Unknown",
};

export const categoryLabels: Record<DashboardCategory, string> = {
  dining: "Dining",
  groceries: "Groceries",
  shopping: "Shopping",
  uncategorized: "Uncategorized",
};

export function transactionAmount({ direction, amountMinor }: Pick<Transaction, "direction" | "amountMinor">) {
  return money(direction === "outflow" || direction === "liability-decrease" ? -amountMinor : amountMinor);
}

export function TransactionTable({ accounts, records, onRecord, showClassification, recordActionsPending }: {
  accounts: { id: string; name: string; maskedNumber: string }[];
  records: Transaction[];
  onRecord?: (id: string, trigger: HTMLButtonElement) => void;
  showClassification?: boolean;
  recordActionsPending?: boolean;
}) {
  const accountNames = new Map(accounts.map(({ id, name, maskedNumber }) => [id, `${name} · ${maskedNumber}`]));
  if (!records.length) return <p className={styles.caption}>No transactions in this period.</p>;

  return (
    <div className={styles.tablewrap} tabIndex={0} role="region" aria-label="Transaction table">
      <table>
        <thead><tr>
          <th scope="col">Description</th><th scope="col">Posted</th><th scope="col">Account</th>
          <th scope="col">Method</th><th scope="col">Direction</th>
          {showClassification && <><th scope="col">Purpose</th><th scope="col">Category</th></>}
          <th scope="col">Amount</th>
        </tr></thead>
        <tbody>
          {records.map((record) => {
            const { id, name, date, accountId, method, direction, purpose, category } = record;
            return (
              <tr key={id}>
                <th scope="row">{onRecord
                  ? <button type="button" className={styles.textbtn} aria-haspopup="dialog"
                    aria-disabled={recordActionsPending}
                    onClick={(event) => {
                      if (!recordActionsPending) onRecord(id, event.currentTarget);
                    }}>{name}</button>
                  : name}</th>
                <td><time dateTime={date}>{formatDate(date)}</time></td>
                <td>{accountNames.get(accountId) ?? "Unassigned"}</td><td>{methods[method]}</td>
                <td>{directions[direction]}</td>
                {showClassification && <>
                  <td>{purposes[purpose]}</td>
                  <td>{purpose === "expense" ? categoryLabels[category ?? "uncategorized"] : "—"}</td>
                </>}
                <td>{transactionAmount(record)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

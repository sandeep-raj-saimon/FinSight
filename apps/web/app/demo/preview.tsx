"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createDemoWorkspace, type DemoScenario, type TransactionFilters } from "../../lib/demo/api";
import { WorkspaceContent, type WorkspaceView } from "./workspace-content";
import styles from "./shell.module.css";

type View = WorkspaceView | "settings";
const navigation: { view: View; label: string; icon: string }[] = [
  { view: "overview", label: "Overview", icon: "▦" },
  { view: "transactions", label: "Transactions", icon: "≡" },
  { view: "bank", label: "Bank accounts", icon: "▥" },
  { view: "cards", label: "Credit cards", icon: "▱" },
  { view: "settings", label: "Settings", icon: "⚙" },
];

const scenarios: { value: DemoScenario; label: string }[] = [
  { value: "success", label: "Sample data" },
  { value: "empty", label: "Empty workspace" },
  { value: "error", label: "Simulated failure" },
];

const profileName = "Alex Morgan";
const signOutKey = "finsight-demo-signed-out";

function Brand() {
  return (
    <div className={styles.brand}>
      <span className={styles.mark} aria-hidden="true"><span /><span /><span /></span>
      FinSight
    </div>
  );
}

function DemoLabel() {
  return <span className={styles.demo}>Demo mode · Sample workspace</span>;
}

function Settings({ scenario, onScenarioChange, onSignOut }: {
  scenario: DemoScenario;
  onScenarioChange: (scenario: DemoScenario) => void;
  onSignOut: () => void;
}) {
  return (
    <>
      <div className={styles.intro}>
        <h1>Settings</h1>
        <p>Manage access to your personal workspace.</p>
      </div>
      <div className={styles.settings}>
        <section className={styles.card} aria-labelledby="demo-account">
          <h2 id="demo-account">Account</h2>
          <p>{profileName} · Sample profile</p>
          <button className={styles.button} type="button" onClick={onSignOut}>Sign out of demo</button>
        </section>
        <section className={styles.card} aria-labelledby="demo-scenarios">
          <h2 id="demo-scenarios">Demo data</h2>
          <p>Choose which response the simulated API returns when you open a screen.</p>
          <fieldset className={styles.scenarios}>
            <legend>Response scenario</legend>
            {scenarios.map(({ value, label }) => (
              <label key={value}>
                <input
                  type="radio"
                  name="scenario"
                  value={value}
                  checked={scenario === value}
                  onChange={() => onScenarioChange(value)}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </section>
      </div>
    </>
  );
}

export function DemoPreview() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [view, setView] = useState<View>("overview");
  const [scenario, setScenario] = useState<DemoScenario>("success");
  const [workspace, setWorkspace] = useState(createDemoWorkspace);
  const [transactions, setTransactions] = useState<{ filters: TransactionFilters; recordId?: string }>({ filters: {} });
  const api = useMemo(() => workspace({ scenario }), [workspace, scenario]);
  const content = useRef<HTMLElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef(false);

  useEffect(() => {
    try {
      setSignedIn(sessionStorage.getItem(signOutKey) !== "true");
    } catch {
      // The sample workspace still works when browser storage is disabled.
      setSignedIn(true);
    }
  }, []);

  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    const target = signedIn ? content.current : continueButton.current;
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [signedIn, view]);

  function navigate(next: View, filters?: TransactionFilters, recordId?: string) {
    if (next === view) return;
    if (next === "transactions") setTransactions({ filters: filters ?? {}, recordId });
    pendingFocus.current = true;
    setView(next);
  }

  function restoreSample() {
    setScenario("success");
    content.current?.focus({ preventScroll: true });
  }

  function changeSession(active: boolean) {
    try {
      if (active) sessionStorage.removeItem(signOutKey);
      else sessionStorage.setItem(signOutKey, "true");
    } catch {
      // Keep sign-in and sign-out usable for the current page.
    }
    pendingFocus.current = true;
    setSignedIn(active);
    if (!active) setWorkspace(() => createDemoWorkspace());
    setView("overview");
    setScenario("success");
  }

  if (signedIn === null) {
    return <main className={styles.opening} role="status">Opening demo workspace…</main>;
  }

  if (!signedIn) {
    return (
      <main className={styles.signInPage}>
        <section className={`${styles.signIn} ${styles.card}`} aria-labelledby="demo-sign-in">
          <div className={styles.signInBrand}><Brand /><DemoLabel /></div>
          <h1 id="demo-sign-in">Sign in to FinSight</h1>
          <p>Sign-in is simulated for this sample workspace. No credentials are needed.</p>
          <button
            className={`${styles.button} ${styles.primary}`}
            type="button"
            ref={continueButton}
            onClick={() => changeSession(true)}
          >
            Continue as {profileName}
          </button>
        </section>
      </main>
    );
  }

  const activePage = navigation.find((item) => item.view === view);

  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#demo-main">Skip to content</a>
      <aside className={styles.rail}>
        <Brand />
        <nav className={styles.nav} aria-label="Main navigation">
          {navigation.map(({ view: destination, label, icon }) => (
            <button
              key={destination}
              type="button"
              aria-current={view === destination ? "page" : undefined}
              onClick={() => navigate(destination)}
            >
              <span className={styles.navIcon} aria-hidden="true">{icon}</span>
              {label}
            </button>
          ))}
        </nav>
        <div className={styles.railFoot}>
          <button className={styles.profile} type="button" onClick={() => navigate("settings")}>
            <span className={styles.avatar} aria-hidden="true">AM</span>
            <span>{profileName}<small>Personal workspace</small></span>
          </button>
        </div>
      </aside>
      <div>
        <header className={styles.top}>
          <strong>{activePage?.label}</strong>
          <DemoLabel />
        </header>
        <main id="demo-main" className={styles.content} ref={content} tabIndex={-1}>
          {view === "settings" ? (
            <Settings scenario={scenario} onScenarioChange={setScenario} onSignOut={() => changeSession(false)} />
          ) : (
            <WorkspaceContent view={view} key={scenario} api={api} navigate={navigate} restoreSample={restoreSample}
              transactionFilters={transactions.filters} transactionRecordId={transactions.recordId} />
          )}
        </main>
      </div>
    </div>
  );
}

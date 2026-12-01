# FinSight web app

The Next.js app owns the browser session and calls the [Go identity API](../../services/identity/README.md) from the server. Use Node.js 24 and PostgreSQL 17 for development.

## Local demo mode

Use Node.js 24 or newer. From this directory, run:

```sh
npm ci
FINSIGHT_DEMO_MODE=true npm run dev
```

Open [the demo workspace](http://127.0.0.1:3000/demo). For a built server, run `npm run build` and then `FINSIGHT_DEMO_MODE=true npm start`. The switch is server-side and defaults to off. Demo mode exposes the sample workspace without credentials and disables the authenticated workspace and Auth0 routes. Leave the switch unset for the Auth0-backed app.

The demo opens in the sample workspace. Use the sidebar to open Overview, Transactions, Bank accounts, Credit cards, or Settings. Overview starts in the latest sample bank statement month. Filter it by reporting month, account, payment method, or purchase category. Use **View coverage** to inspect the statement dates behind each account’s coverage.

Use **Settings** to sign out, then **Continue as Alex Morgan** to return. This sign-in is simulated and collects no credentials. Sign-out is remembered within the browser tab and does not change any Auth0 session.

Under **Response scenario** in Settings, select **Sample data**, **Empty workspace**, or **Simulated failure**, then open a data screen. Requests settle after a short delay so the loading state is visible. **Restore sample data** recovers from the simulated failure. The adapter runs in memory and only returns synthetic INR records.

Use `createDemoApi({ scenario: "success" })` from `lib/demo/api.ts` for the overview or individual bank, card, loan, and transaction reads. Amounts are integer paise, dates are calendar days, and each transaction has a separate direction field. The sample adapts the October 2026 [product walkthrough](../../docs/product/web-design.md) and includes illustrative activity through November 8. The loan fixture uses four equal principal payments with 1% monthly interest on the remaining principal.

The dashboard reads from the typed `getDashboard(filters)` mock API. Spending sums records explicitly classified as expenses. Income sums identified bank inflows, and net bank cashflow subtracts recorded bank outflows from recorded inflows. Bank repayments, withdrawals, and uncategorized bank movements remain visible in that cashflow. The selected category limits all metrics to matching purchases, which can leave no matching income or bank movements. Coverage describes the union of statement dates in the selected calendar month, independently of payment-method and category filters. Card balances and minimums are the as-issued statement figures. All calculations describe the synthetic workspace. Production analytics, reconciliation, and coverage rules depend on the corresponding backend contracts.

In **Transactions**, search the recorded descriptions and combine month, account, payment method, purpose, and purchase category filters. The mock API sorts by posted date, then by ID for ties, and returns six records per page. Opening a recent entry from Overview keeps its reporting filters and opens that record's details.

Statement-backed records show the sample source period, page, and row. Activity references identify records outside a statement. You can recategorize sample purchases and inspect their revision history. Corrections update this demo workspace and its dashboard, then reset on reload or demo sign-out. Source records remain unchanged. Tenant-scoped persistence, production provenance and reconciliation require the owning backend contracts.

In **Bank accounts**, open the September current-account statement to compare a sample extraction of ₹850 with the source row showing ₹580. Enter the source amount and confirm the category to accept the entry in this demo session. The accepted entry links to its ledger record and appears in the September dashboard and statement coverage. The September sample has no opening or closing balance. October displays balances from the accepted sample statements. The November savings statement shows a simulated processing snapshot. Reviewed entries reset on reload or demo sign-out.

In **Credit cards**, choose a masked card, a billing cycle, and which activity to display. The current outstanding is the sample snapshot as of 8 November 2026. Statement balances and minimums are shown as issued. In-cycle spending counts expense debits, and payments count only recorded card-side repayment credits for that statement. A payment row opens its ledger source. Recorded credits are evidence of activity and their allocation to a particular obligation is tracked by the reconciliation work.

## Nonproduction Auth0

Use the settings in [ADR-002](../../docs/adr/002-authentication-and-session-management.md). Create the nonproduction Regular Web Application and API in the nonproduction tenant. Enable the hosted email and password connection, Authorization Code and Refresh Token grants, and allow offline access for the API. Register the exact application origin and callback URL. For the example origin, register `http://localhost:3000/auth/callback` as the callback. Use the `access_token` dialect, RS256, and the two user-delegated session scopes. Require the explicit FinSight web client grant and deny machine access. Configure the approved token and session lifetimes.

Create `.env.local` from [`.env.example`](.env.example). Set the Auth0 settings with the nonproduction values. Generate independent 32-byte hexadecimal values for `AUTH0_SECRET` and `FINSIGHT_WEB_SESSION_KEY`, for example with `openssl rand -hex 32` for each. The first protects SDK cookies and the second encrypts stored session payloads. Use the same two values across replicas of the same web environment. A change to either value invalidates existing sessions. Configure `FINSIGHT_API_BASE_URL` as an HTTPS origin in deployed environments.

## Database and startup

Follow the [PostgreSQL role and migration setup](../../infrastructure/docker/README.md#application-database-roles). Apply the web session migrations as `finsight_web_owner` and set `FINSIGHT_WEB_DATABASE_URL` to the `finsight_web_runtime` connection. Use TLS for deployed database connections. Exclude callback query strings, authorization headers and cookies from deployed ingress logs. Run from this directory.

```sh
npm ci
npm run dev
```

Open the origin configured in `APP_BASE_URL`, sign in with a synthetic account, and verify that the overview loads. Use **Sign out** on the overview to end the FinSight session. An explicit subsequent login may reuse the upstream Auth0 session.

## Checks

Run `npm test` and `npm run build`. To exercise the database-backed tests, set `FINSIGHT_WEB_TEST_DATABASE_URL` to the `finsight_web_runtime` connection on a disposable database with both owners' migrations applied. CI verifies the role's identity table access is denied.

For hosted verification, follow the [nonproduction checklist](../../packages/contracts/openapi/session-v1-verification.md#hosted-nonproduction-verification). Expired rows are inaccessible and each new login clears a bounded batch. Owners can delete remaining expired rows with `DELETE FROM web_sessions.sessions WHERE expires_at <= statement_timestamp()` under their approved retention schedule.

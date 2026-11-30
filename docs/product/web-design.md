# FinSight web application design

Open the [interactive prototype](prototype.html) directly in a browser. It uses synthetic INR data and runs locally. The Next.js product will ship these workflows alongside their backend slices.

| Screen | Main interaction | First release slice |
|---|---|---|
| Sign-in, Overview and Settings | Enter the workspace, see a first-use empty state and sign out | M0 |
| Documents | Upload either statement type, track progress, inspect a source preview, and manage stored originals | Upload and document management in M1, processing in M2.1 and M2.2 |
| Transactions | Inspect accepted records, review candidate fields against the statement page, and see correction history | Card in M2.1, bank in M2.2, unified filters in M3 |
| Credit cards | See statement dates, statement balances and due dates, and inspect repayment evidence | Accepted statements in M2.1, repayment status in M3 |
| Bank accounts | Inspect masked accounts, statement periods, available opening and closing balances, methods and source rows | M2.2 |
| Reconciliation | See both entries and their sources, then confirm, reject or unmatch | M3 |
| Unified Overview | Filter by month, account and payment method. Inspect category breakdowns, bank cashflow, card obligations and coverage | M3 |
| AI assistant | Compare accounts and methods, and inspect the records and gaps behind answers | M4 |

## Review the design

### Demo the statement upload

1. Open **Documents** and choose **Upload statement**. Pick a bank or credit card statement and select **Upload sample statement**. The library shows upload progress and then processing.
2. When the statement needs review, select **Review** and compare the extracted amount with the sample source excerpt. Save the corrected amount, then find the accepted record in **Transactions** and open its source. Select **November** in **Overview** to see the recorded spending update.
3. To show recovery, select **Simulate a temporary processing failure** when uploading an unused sample. Open **See error**, then choose **Retry processing**. The same library entry returns to processing and then becomes ready for review.

Refresh the browser before a new demo to reset the workspace. The upload picks from built-in samples and runs entirely in the browser.

### Explore the workspace

1. Open **Overview** in October. The ₹8,000 spending total covers ₹5,000 on credit card, ₹2,000 by debit card and ₹1,000 via UPI. The ₹5,000 card bill payment remains visible in bank cashflow. Open **View coverage** to see which accounts lack accepted statements.
2. Open **Bank accounts** and select the September current account statement. Compare the proposed amount with the source excerpt, enter the corrected value, and follow the accepted record to its source from **Transactions**.
3. Open **Reconciliation**. Inspect both entries in a suggested match, then confirm, reject or unmatch. Both entries remain accessible. The transfer classification and card repayment status reflect the decision.
4. Open **AI assistant** and select the cross-account spending question. Open a citation and then its source statement excerpt. An unsupported question demonstrates how the assistant explains missing evidence.

The prototype uses in-memory demo state and sample excerpts. Refreshing restores the sample workspace. Real uploads, authenticated access, original document download and deletion, persistence, model calls and API-backed loading and error handling belong to the corresponding implementation milestones.

## Display rules

Use readable labels alongside colour. Give errors a recovery action and keep keyboard focus visible. Preserve IDs and dates when drilling into a record. Distinguish a statement’s last reported balance from a current liability, and show income, net recorded bank cashflow and spending as separate metrics. Show signed movement through explicit direction, and keep unknown methods and purposes visible. The prototype’s net bank cashflow uses signed recorded bank movements under the active filters. Final cross-account transfer, refund, currency, timezone and savings semantics remain subject to the SDR’s open decisions.

See the [requirements](requirements.md) and [roadmap](roadmap.md).

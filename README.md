# RECON

Resume interrupted USDC payrolls on Stellar Testnet. Upload the same spreadsheet to find confirmed payments, hold uncertain results and review only what remains. Never enter a seed phrase. No mainnet mode.

[Architecture and recovery rules](docs/ARCHITECTURE.md) · [Private deployment](docs/LOCAL.md)

## Run

Use Node 24 and npm. Run `npm ci`, then `npm start`. Open http://127.0.0.1:4173. With the workspace-local npm bootstrap already installed, you can also run `node .tools/package/bin/npm-cli.js run build` followed by `node server.js`.

## Reproduce the interruption

1. Choose Try demo, then Fresh demo for a clean simulated account.
2. Choose New payroll and download Sample CSV. Upload it or choose Use sample payroll.
3. By default all ready recipients are included. Select **Test interruption** on a fresh payroll with six or more recipients, simulate five payments, then choose Reconnect. You can also reload the tab.
4. Upload the same file again or choose Resume payroll. Check the five confirmed rows and simulate the remaining seven.
5. Select Verify payroll for the simulation report. Close it and upload once more. All 12 should be confirmed with no send button. Open Transactions to inspect blocked references, receipts and export the full payment report.

The sample totals 5,500 simulated USDC. Its random addresses are for simulation only. The simulation does not contact Stellar. The pause between batches is deliberate.

## Testnet

Varial (formerly Freighter) must be set to testnet. Login signs a short-lived sequence-zero challenge that the server never submits. Payments require separate signatures. Use funded testnet accounts that already trust Circle test USDC. The sender also needs test XLM for fees and reserves. See [Circle's issuer list](https://developers.circle.com/stablecoins/usdc-contract-addresses). Use Verify payroll to check the active CSV against live Stellar records.

CSV header is `name,wallet,reference,amount`. Use 1–100 rows, G addresses, unique case-sensitive references and positive amounts with up to two decimals. References must remain stable across files. A new reference can pay the same recipient again.

## Recovery limits

SQLite reserves each sender and reference together before signing. The transaction hash identifies the complete batch. A pending record blocks retries. Horizon confirmation resolves it. A recorded failure or a recent expired transaction absent from Horizon after a grace period can free a reservation. Older unresolved transactions stay locked for manual investigation. Avoid deleting recon.sqlite or using another instance. Payments sent outside this installation are invisible.

The last reviewed payroll is stored in browser local storage. Keep the CSV to recover elsewhere. Local files and browser storage contain personal data in plain text. Use fictional data on a private machine. Demo sessions use random browser tokens. Keep the local server private.

## Checks

Run `node --test` for validation, reservation, recovery, stale approval and login tests. After building, run `node smoke.mjs` with Chrome installed for the simulated browser flow and mobile width check. Run `node mobile.mjs` to test the complete touch workflow at four widths. These tests use isolated databases.

## Verified testnet run

Run `node testnet.mjs` to repeat with fresh disposable accounts. This performs publicly visible Stellar testnet operations. The script uses Friendbot, sets up USDC trustlines and requests 1 test USDC for at most 5 test XLM using a direct testnet exchange path. It needs network access and available testnet liquidity. It signs locally in memory and uses a separate in-memory database. No secrets are written. The browser demo stays separate.

The run on December 17 used 0.01 test USDC per recipient. The script checked each operation's destination, issuer, amount and success and verified 12 confirmed references with zero new payments requested on retry.

- [Setup](https://horizon-testnet.stellar.org/transactions/ed6413b11f918358839a323559c07700d7a3b1476997f48f8a7e220d80339d7b)
- [First five](https://horizon-testnet.stellar.org/transactions/736b17f8b98874e39fa4f5d6ec3e0cceb3276474910c8bbd9317c477dc546e5f/operations)
- [Remaining seven](https://horizon-testnet.stellar.org/transactions/598ae1dba442cc0644b3015c4625cb9a9dfaf8d8d00582430f6ae94010f99d63/operations)

For the browser check, open the local site in an extension-enabled browser with Varial set to testnet. Use a separate test wallet with test XLM and at least 0.12 Circle test USDC. Connect, sign the login challenge, then use New payroll and download public/testnet.csv. Select Test interruption, confirm five transfers, reload and review seven, then retry the original file. Testnet resets can invalidate these addresses and links. The wallet run completed in two batches. Loss of the submission response was tested separately with simulated network failures.

## Payroll workspace

- **Payrolls** keeps the full reviewed recipient list, independently of the current dashboard. Select a run to open the timeline, resume, inspect a receipt or verify it. The original name is retained when identical rows are uploaded again. Older entries reconstructed by label may include only the recorded payments. Keep the original file.
- **Recipients** stores names and Stellar addresses per sender. Save recipients during review or add them individually. Select multiple recipients to enter fresh references and amounts without uploading another file. Removing a contact leaves receipts intact.
- **CSV mapping** accepts different headings, column order and extra columns. Confirm the four mappings against the first row. Unused fields are discarded.
- **Preflight** checks every unpaid destination, including later batches. It checks the aggregated amount per wallet, USDC authorization and available trustline capacity. A failed lookup holds the run. The balance is checked again before payment. No preflight can guarantee a later transaction succeeds.
- **Duplicate warnings** compare wallet and amount across the file, pending transfers and the last 24 hours of local history. A possible match requires acknowledgment. An already confirmed reference remains blocked. New references with changed amounts can evade this heuristic.
- **Audit PDF** is available after every row matches. Downloading checks the payroll again. Testnet certificates have a QR code for each transaction. Demo PDFs are labeled as simulations. The report is a local snapshot, not a signed attestation. Keep it private.
- **Notifications** in the bell show the latest update per payroll on refresh. Read markers are local to this browser. The question mark opens setup, recovery and reporting help.

Use `node workflow-check.mjs` for the workspace browser tests and `node landing-check.mjs` for responsive landing page checks. Both use isolated data. The local SQLite file now contains saved recipient details, event history and reviewed payrolls. Never publish it.

## Comparing payrolls and practicing recovery

Open Payrolls, select the original run and choose **Compare CSV**. RECON matches rows by case-sensitive payment reference. An ordinary upload also looks for another saved file with overlapping references or the same payroll name. The comparison identifies its baseline. Changing a reference appears as a removal and an addition. A revision never deletes an earlier payroll or reverses a transfer.

Under **Recovery**, review incomplete runs, pending approvals and conflicts. Each revision has its own status. The unreserved amount excludes pending and previously recorded references. Overlapping revisions may describe the same obligations, so avoid adding their balances together.

Checks flag different names sharing a wallet, changed payment details and amounts at least three times the median in files with three or more rows. Acknowledging a warning cannot unlock an existing confirmed reference.

Choose **Try demo → Recovery** to practice lost connectivity, duplicate uploads or rejected approval. Each shortcut sets up an isolated simulated state. **Return to demo** restores the original demo account. No wallet signature or Stellar submission occurs in these scenarios.

Open a confirmed payment and download an individual receipt PDF. The testnet version requires fresh verification and includes a QR link to the public batch. A recipient can view that evidence without logging in. Protect names and references when sharing. Simulation receipts have no blockchain link.

Run `node recovery-check.mjs` for desktop and phone coverage of this workflow.

## Vercel hosting

Use Node 24 and connect a private Vercel Blob store with BLOB_READ_WRITE_TOKEN. Keep untrusted preview builds away from production storage. The hosted API restores a separate SQLite snapshot per wallet or demo, saves changes conditionally before returning signing requests, and removes temporary files. If another request wins a write, refresh to reconcile before proceeding. This is a small Testnet demo. Use fictional data only. Uploaded payroll records persist in storage and the operator can read them. There is no automatic retention limit. Duplicate protection is scoped to a single installation. Never replay a previously paid local payroll on the hosted site.

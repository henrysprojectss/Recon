# How RECON recovers a payroll

```mermaid
flowchart LR
    CSV[Original CSV] --> UI[Browser]
    UI -->|Review| API[Local RECON API]
    API <-->|Sender and reference| DB[(SQLite)]
    API -->|Unsigned testnet batch| UI
    UI <-->|Request user approval| V[Varial wallet]
    UI -->|Signed batch| API
    API <-->|Submit and check hash| H[Stellar Testnet via Horizon]
    API -->|Compare payment operations| R[Verification report]
    R --> UI
    API -->|Simulation only| D[Isolated demo records]
```

## One reference through an interruption

The CSV gives a payment a stable reference. The server combines it with the sender address. A SQL transaction reserves every reference in a batch before the wallet signs anything. If another tab takes even one reference, the whole competing reservation rolls back. The payroll name is a label. Changing it does not reset the references.

| Observation | Decision |
| --- | --- |
| New reference | Include in the next review |
| Known reference with a different name, destination or amount | Stop and show a conflict |
| Wallet closes, response disappears or network is offline | Keep pending and check the same transaction hash |
| Transaction is confirmed | Exclude the paid reference from subsequent approvals |
| Stellar records a failure | Release that reservation for review |
| Missing transaction | Only release after a closed ledger passes expiry by 30 seconds and is within one hour of expiry. Otherwise hold for investigation. |

## What the verifier proves

For the active CSV, RECON groups original payments by hash. It reads the transaction and operations from Horizon. The transaction must belong to the sender and have succeeded. Every stored payment in the batch must match one distinct successful operation with that source, destination, amount, asset and issuer. Unavailable evidence stays unverified. Historical mappings come from SQLite. Names and references are not written to Stellar. Missing evidence does not imply a payment failed.

The duplicate panel counts one attempt per previously confirmed row encountered during an explicit review. For example, reviewing five paid rows three times and then twelve paid rows once produces 27 attempts. The unique blocked amount counts each reference once. This is a record of reviews, not a claim about money actually saved.

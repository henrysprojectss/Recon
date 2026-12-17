// A transaction is atomic. Match the full multiset of stored operations,
// consuming each operation once even when two recipients share a wallet.
export async function verify(server, sender, history, review, demo, issuer) {
  const checks = new Map();
  for (const row of review) {
    if (row.status !== "Confirmed" || checks.has(row.hash)) continue;
    const hash = row.hash;
    if (demo) {
      checks.set(hash, "Matched");
      continue;
    }
    try {
      const batch = history.filter((r) => r.hash === hash);
      const [tx, response] = await Promise.all([
        server.transactions().transaction(hash).call(),
        server.operations().forTransaction(hash).limit(100).call(),
      ]);
      const ops = [...response.records];
      const valid =
        tx.successful &&
        tx.hash === hash &&
        tx.source_account === sender &&
        ops.length === batch.length &&
        batch.every((r) => {
          const index = ops.findIndex(
            (o) =>
              o.transaction_hash === hash &&
              o.transaction_successful &&
              o.type === "payment" &&
              o.source_account === sender &&
              o.to === r.wallet &&
              o.asset_code === "USDC" &&
              o.asset_issuer === issuer &&
              o.amount === (r.cents / 100).toFixed(7),
          );
          if (index === -1) return false;
          ops.splice(index, 1);
          return true;
        });
      checks.set(hash, valid ? "Matched" : "Mismatch");
    } catch {
      checks.set(hash, "Unavailable");
    }
  }
  const rows = review.map((r) => ({
    ...r,
    result:
      r.status === "Confirmed"
        ? checks.get(r.hash)
        : r.status === "Ready"
          ? "Unpaid"
          : r.status,
  }));
  return { rows, matched: rows.filter((r) => r.result === "Matched").length };
}

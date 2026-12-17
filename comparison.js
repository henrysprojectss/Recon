import { parseCSV } from "./core.js";

// References identify obligations across files. Never infer a match by name.
export function compare(runs, rows, baseline, payroll) {
  const current = new Map(rows.map((r) => [r.ref, r]));
  const candidates = runs.map((run) => {
    const old = parseCSV(run.csv);
    const overlap = old.filter((r) => current.has(r.ref)).length;
    return { run, old, overlap };
  });
  const selected = baseline
    ? candidates.find((c) => c.run.id === baseline)
    : candidates
        .filter((c) => c.overlap || c.run.payroll === payroll)
        .sort(
          (a, b) =>
            b.overlap - a.overlap ||
            Number(b.run.payroll === payroll) -
              Number(a.run.payroll === payroll) ||
            b.run.created - a.run.created,
        )[0];
  if (!selected) {
    if (baseline) throw Error("Original payroll unavailable");
    return null;
  }
  const { run, old } = selected;
  const prior = new Map(old.map((r) => [r.ref, r]));
  const changes = [];
  let unchanged = 0;
  for (const row of rows) {
    const before = prior.get(row.ref);
    if (!before) changes.push({ ref: row.ref, kind: "Added", after: row });
    else if (["name", "wallet", "cents"].some((k) => before[k] !== row[k]))
      changes.push({ ref: row.ref, kind: "Changed", before, after: row });
    else unchanged++;
  }
  for (const before of old)
    if (!current.has(before.ref))
      changes.push({ ref: before.ref, kind: "Removed", before });
  return {
    id: run.id,
    payroll: run.payroll,
    changes,
    unchanged,
    previous: run.cents,
  };
}

export function anomalies(rows, comparison) {
  const flags = [];
  const sorted = rows.map((r) => r.cents).sort((a, b) => a - b);
  const median =
    (sorted[Math.floor((sorted.length - 1) / 2)] +
      sorted[Math.floor(sorted.length / 2)]) /
    2;
  const wallets = Map.groupBy(rows, (r) => r.wallet);
  for (const row of rows) {
    if (row.status !== "Ready") continue;
    if (rows.length >= 3 && row.cents >= 3 * median)
      flags.push({
        ref: row.ref,
        reason: "At least 3× the payroll median",
        median,
      });
    const related = wallets.get(row.wallet);
    if (new Set(related.map((r) => r.name.toLowerCase())).size > 1)
      flags.push({
        ref: row.ref,
        reason: "Different names share this wallet",
        refs: related.map((r) => r.ref),
      });
    const change = comparison?.changes.find(
      (c) => c.ref === row.ref && c.kind === "Changed",
    );
    if (change)
      flags.push({
        ref: row.ref,
        reason: "Changed payment details",
        before: change.before,
      });
  }
  return flags;
}

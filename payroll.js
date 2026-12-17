import { parse } from "csv-parse/sync";
import { createHash } from "node:crypto";
import { parseCSV } from "./core.js";
import { StrKey } from "@stellar/stellar-sdk";

const header = "name,wallet,reference,amount";
export function encode(rows) {
  return (
    header +
    "\n" +
    rows
      .map((r) =>
        [r.name, r.wallet, r.ref, (r.cents / 100).toFixed(2)]
          .map((x) => '"' + x.replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\n")
  );
}
export function mapFile(csv, mapping) {
  const [columns, ...lines] = parse(csv, {
    trim: true,
    bom: true,
    skip_empty_lines: true,
  });
  if (
    !columns ||
    columns.length < 4 ||
    columns.length > 100 ||
    !lines.length ||
    lines.length > 100
  )
    throw Error("Use 4–100 columns and 1–100 recipients.");
  if (!mapping) return { columns, example: lines[0] };
  if (
    !Array.isArray(mapping) ||
    mapping.length !== 4 ||
    new Set(mapping).size !== 4 ||
    mapping.some((i) => !Number.isInteger(i) || i < 0 || i >= columns.length)
  )
    throw Error("Select a different column for each field.");
  const mapped =
    header +
    "\n" +
    lines
      .map((row) =>
        mapping.map((i) => '"' + row[i].replaceAll('"', '""') + '"').join(","),
      )
      .join("\n");
  return { csv: mapped };
}
export function init(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS runs(sender TEXT,id TEXT,payroll TEXT,csv TEXT,created INTEGER,PRIMARY KEY(sender,id));
 CREATE TABLE IF NOT EXISTS events(sender TEXT,id TEXT,time INTEGER,message TEXT);
 CREATE INDEX IF NOT EXISTS events_by_run ON events(sender,id);
 CREATE TABLE IF NOT EXISTS contacts(sender TEXT,wallet TEXT,name TEXT,PRIMARY KEY(sender,wallet));`);
}
const identity = (rows) =>
  createHash("sha256")
    .update(
      JSON.stringify(
        rows
          .map((r) => [r.ref, r.wallet, r.cents, r.name])
          .sort((a, b) => (a[0] < b[0] ? -1 : 1)),
      ),
    )
    .digest("hex");
export function workspace(db, sender, history) {
  const payments = new Map(history.map((r) => [r.ref, r]));
  const event = (id, message) =>
    db
      .prepare("INSERT INTO events VALUES(?,?,?,?)")
      .run(sender, id, Date.now(), message);
  const save = (payroll, rows, legacy = false) => {
    const id = identity(rows);
    const result = db
      .prepare("INSERT OR IGNORE INTO runs VALUES(?,?,?,?,?)")
      .run(
        sender,
        id,
        payroll,
        encode(rows),
        legacy ? Math.min(...rows.map((r) => r.time)) : Date.now(),
      );
    if (result.changes && !legacy)
      event(id, "Payroll reviewed · " + rows.length + " recipients");
    return id;
  };
  function list() {
    let runs = db
      .prepare("SELECT * FROM runs WHERE sender=? ORDER BY created DESC")
      .all(sender);
    const known = new Set(
      runs.flatMap((r) => parseCSV(r.csv).map((x) => x.ref)),
    );
    const missing = history.filter((r) => !known.has(r.ref));
    for (const [name, rows] of Map.groupBy(missing, (r) => r.payroll))
      save(name, rows, true);
    if (missing.length)
      runs = db
        .prepare("SELECT * FROM runs WHERE sender=? ORDER BY created DESC")
        .all(sender);
    return runs
      .map(({ id, payroll, csv, created }) => {
        const rows = parseCSV(csv);
        const events = db
          .prepare("SELECT time,message FROM events WHERE sender=? AND id=?")
          .all(sender, id);
        const linked = rows.map((r) => payments.get(r.ref)).filter((r) => r);
        const conflict = rows.some((r) => {
          const p = payments.get(r.ref);
          return (
            p &&
            (p.name !== r.name || p.cents !== r.cents || p.wallet !== r.wallet)
          );
        });
        const matches = (r) =>
          rows.some(
            (x) =>
              x.ref === r.ref &&
              x.wallet === r.wallet &&
              x.name === r.name &&
              x.cents === r.cents,
          );
        const confirmed = linked.filter(
          (r) => r.status === "Confirmed" && matches(r),
        );
        for (const [, group] of Map.groupBy(
          linked.filter(matches),
          (r) => r.hash,
        ))
          events.push({
            time: group[0].time,
            message: group.length + " payments · " + group[0].status,
            ref: group[0].ref,
          });
        events.sort((a, b) => b.time - a.time);
        const status = conflict
          ? "Conflict"
          : linked.some((r) => r.status === "Pending")
            ? "Pending"
            : confirmed.length === rows.length
              ? "Complete"
              : confirmed.length
                ? "In progress"
                : "Ready";
        return {
          id,
          payroll,
          csv,
          created,
          status,
          events,
          count: rows.length,
          paid: confirmed.length,
          pending: linked.filter((r) => r.status === "Pending").length,
          remaining: rows
            .filter((r) => !payments.has(r.ref))
            .reduce((sum, r) => sum + r.cents, 0),
          cents: rows.reduce((n, r) => n + r.cents, 0),
          legacy: !events.some((e) => e.message.startsWith("Payroll reviewed")),
        };
      })
      .sort(
        (a, b) =>
          (b.events[0]?.time || b.created) - (a.events[0]?.time || a.created),
      );
  }
  function get(id) {
    const run = list().find((r) => r.id === id);
    if (!run) throw Error("Payroll unavailable.");
    return run;
  }
  function contact({ name, wallet, remove }) {
    if (!StrKey.isValidEd25519PublicKey(wallet))
      throw Error("Enter a valid Stellar G address.");
    if (remove)
      return db
        .prepare("DELETE FROM contacts WHERE sender=? AND wallet=?")
        .run(sender, wallet);
    parseCSV(encode([{ name, wallet, ref: "check", cents: 1 }]));
    db.prepare("INSERT OR REPLACE INTO contacts VALUES(?,?,?)").run(
      sender,
      wallet,
      name.trim(),
    );
  }
  return { save, list, get, event, contact, identity };
}
export function risks(rows, history) {
  const warnings = [];
  const prior = history.filter(
    (r) => r.status === "Pending" || r.time > Date.now() - 86400000,
  );
  for (const row of rows.filter((r) => r.status === "Ready")) {
    const match = prior.find(
      (p) =>
        p.wallet === row.wallet && p.cents === row.cents && p.ref !== row.ref,
    );
    if (match)
      warnings.push({
        ref: row.ref,
        original: match.ref,
        time: match.time || 0,
        status: match.status,
      });
    prior.push({ ...row, status: "Same CSV" });
  }
  return warnings;
}
export async function health(rows, sender, demo, load, trust) {
  const wallets = Map.groupBy(
    rows.filter((r) => r.status === "Ready"),
    (r) => r.wallet,
  );
  const queue = [...wallets],
    checks = [];
  async function worker() {
    while (queue.length) {
      const [wallet, group] = queue.shift();
      let issue = "";
      try {
        if (wallet === sender) throw Error("Sender address");
        if (!demo) {
          const line = trust(await load(wallet));
          if (
            Number(line.limit) -
              Number(line.balance) -
              Number(line.buying_liabilities) <
            group.reduce((n, r) => n + r.cents, 0) / 100
          )
            issue = "Trustline limit exceeded";
        }
      } catch (e) {
        issue = e.message.startsWith("Missing")
          ? "Missing authorized USDC trustline"
          : e.message === "Sender address"
            ? e.message
            : "Account unavailable · check address or connection";
      }
      checks.push({ wallet, ok: !issue, issue, refs: group.map((r) => r.ref) });
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  return checks;
}

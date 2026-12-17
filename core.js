import { DatabaseSync } from "node:sqlite";
import { parse } from "csv-parse/sync";
import { StrKey } from "@stellar/stellar-sdk";

export function parseCSV(csv) {
  const [head, ...rows] = parse(csv, {
    trim: true,
    bom: true,
    skip_empty_lines: true,
  });
  if (
    head?.map((x) => x.toLowerCase()).join() !==
      "name,wallet,reference,amount" ||
    !rows.length ||
    rows.length > 100
  )
    throw Error("Use the sample columns and 1–100 recipients.");
  const seen = new Set();
  const errors = [];
  const parsed = rows.map((fields, i) => {
    const [name, wallet, ref, amount] = fields.map((x) => x.trim());
    const fail = (msg) => {
      errors.push("Row " + (i + 2) + " — " + msg);
    };
    if (!name || name.length > 80 || /^[=+@-]|[\x00-\x1f]/.test(name))
      fail("Invalid name");
    if (!StrKey.isValidEd25519PublicKey(wallet))
      fail("Invalid Stellar address");
    if (!/^[a-zA-Z0-9][\w.-]{0,63}$/.test(ref) || seen.has(ref))
      fail("Invalid or repeated reference");
    seen.add(ref);
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0)
      fail("Enter a positive amount with at most two decimals");
    return { name, wallet, ref, cents: Math.round(Number(amount) * 100) };
  });
  if (errors.length) throw Error(errors.join(" · "));
  return parsed;
}

export class Ledger {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS payments(sender TEXT,ref TEXT,name TEXT,wallet TEXT,cents INTEGER,payroll TEXT,hash TEXT,status TEXT,time INTEGER,expires INTEGER,PRIMARY KEY(sender,ref));
   CREATE TABLE IF NOT EXISTS blocks(sender TEXT,ref TEXT,time INTEGER);`);
  }
  history(sender) {
    return this.db
      .prepare("SELECT * FROM payments WHERE sender=? ORDER BY time DESC")
      .all(sender);
  }
  review(sender, rows, log = false) {
    const find = this.db.prepare(
      "SELECT * FROM payments WHERE sender=? AND ref=?",
    );
    return rows.map((row) => {
      const old = find.get(sender, row.ref);
      const status = !old
        ? "Ready"
        : old.wallet !== row.wallet ||
            old.cents !== row.cents ||
            old.name !== row.name
          ? "Conflict"
          : old.status;
      if (log && status === "Confirmed")
        this.db
          .prepare("INSERT INTO blocks VALUES(?,?,?)")
          .run(sender, row.ref, Date.now());
      return { ...row, status, hash: old?.hash };
    });
  }
  reserve(sender, rows, hash, payroll, expires = 0) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const insert = this.db.prepare(
        "INSERT INTO payments VALUES(?,?,?,?,?,?,?,'Pending',?,?)",
      );
      for (const r of rows)
        insert.run(
          sender,
          r.ref,
          r.name,
          r.wallet,
          r.cents,
          payroll,
          hash,
          Date.now(),
          expires,
        );
      this.db.exec("COMMIT");
    } catch {
      this.db.exec("ROLLBACK");
      throw Error("Payment already reserved. Refresh before retrying.");
    }
  }
  confirm(sender, hash, time = Date.now()) {
    this.db
      .prepare(
        "UPDATE payments SET status='Confirmed',time=? WHERE sender=? AND hash=? AND status='Pending'",
      )
      .run(time, sender, hash);
  }
}

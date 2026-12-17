import { compare, anomalies } from "./comparison.js";
import { workspace, init, mapFile, health, risks } from "./payroll.js";
import { certificate } from "./certificate.js";
import { verify } from "./verify.js";
import express from "express";
import { randomUUID } from "node:crypto";
import {
  Keypair,
  Account,
  Networks,
  TransactionBuilder,
  Operation,
  Asset,
  Horizon,
  Memo,
} from "@stellar/stellar-sdk";
import { Ledger, parseCSV } from "./core.js";
const networkPassphrase = Networks.TESTNET;
const issuer = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const asset = new Asset("USDC", issuer);
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const sample =
  "name,wallet,reference,amount\n" +
  [
    "Amara Obi",
    "David Cole",
    "Sarah Lane",
    "James Kim",
    "Daniel West",
    "Zainab Ali",
    "Maya Johnson",
    "Ada Okafor",
    "Alex Ford",
    "Tomi Ade",
    "Ella Brown",
    "Noah Lee",
  ]
    .map((name, i) =>
      [
        name,
        Keypair.random().publicKey(),
        "DEC-" + (101 + i),
        [500, 250, 400, 350, 500, 450, 600, 750, 200, 800, 400, 300][i],
      ].join(","),
    )
    .join("\n");
export const fromXdr = (x) => TransactionBuilder.fromXDR(x, networkPassphrase);
const id = (tx) => Buffer.from(tx.hash()).toString("hex");
const builder = (account, fee = "100") =>
  new TransactionBuilder(account, { networkPassphrase, fee });
function trust(account) {
  const line = account.balances.find(
    (b) =>
      b.asset_code === "USDC" && b.asset_issuer === issuer && b.is_authorized,
  );
  if (!line)
    throw Error("Missing authorized test USDC trustline for " + account.id);
  return line;
}
async function load(server, address) {
  try {
    return await server.loadAccount(address);
  } catch {
    throw Error("Could not load testnet account " + address);
  }
}
export function app(path, server = horizon) {
  const api = express(),
    ledger = new Ledger(path),
    sessions = new Map(),
    challenges = new Map();
  const db = ledger.db;
  init(db);
  db.exec(
    "CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT)",
  );
  db.prepare("INSERT OR IGNORE INTO settings VALUES('sample',?)").run(sample);
  const fixture = db
    .prepare("SELECT value FROM settings WHERE key='sample'")
    .get().value;
  async function reconcile(sender) {
    for (const p of db
      .prepare(
        "SELECT DISTINCT hash,expires FROM payments WHERE sender=? AND status='Pending'",
      )
      .all(sender)) {
      const release = (message) => {
        const history = ledger.history(sender);
        const refs = new Set(
          history.filter((r) => r.hash === p.hash).map((r) => r.ref),
        );
        const book = workspace(db, sender, history);
        const runs = book
          .list()
          .filter((run) => parseCSV(run.csv).some((r) => refs.has(r.ref)));
        const removed = db
          .prepare(
            "DELETE FROM payments WHERE sender=? AND hash=? AND status='Pending'",
          )
          .run(sender, p.hash);
        if (removed.changes)
          for (const run of runs)
            book.event(
              run.id,
              message + " · " + removed.changes + " returned to review",
            );
      };
      try {
        const latest = await server.ledgers().order("desc").limit(1).call();
        const closed = Date.parse(latest.records[0].closed_at);
        try {
          const tx = await server.transactions().transaction(p.hash).call();
          if (tx.successful)
            ledger.confirm(sender, p.hash, Date.parse(tx.created_at));
          else release("Transaction failed");
        } catch (err) {
          // A missing record alone never proves failure. Only use recent, fully ingested ledgers.
          if (
            err.response?.status === 404 &&
            closed > p.expires + 30000 &&
            closed < p.expires + 3600000
          )
            release("Approval expired");
        }
      } catch {
        /* keep uncertain payments locked */
      }
    }
  }
  api.disable("x-powered-by");
  api.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    });
    if (req.path.startsWith("/api/")) res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/health", (_req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ ok: true });
  });
  api.use(express.static("public"), express.json({ limit: "150kb" }));
  api.locals.handle = async (req, res) => {
    try {
      if (
        !req.is("application/json") ||
        (req.headers.origin &&
          req.headers.origin !==
            (process.env.PUBLIC_ORIGIN ||
              (process.env.VERCEL ? "https://" : "http://") + req.headers.host))
      )
        throw Error("Invalid origin");
      for (const [id, expires] of challenges)
        if (expires <= Date.now()) challenges.delete(id);
      for (const [id, session] of sessions)
        if (session.until <= Date.now()) sessions.delete(id);
      const { address, signed, csv, payroll } = req.body,
        action = req.params.action;
      if (action === "challenge") {
        Keypair.fromPublicKey(address);
        const tx = builder(new Account(address, "-1"))
          .addOperation(
            Operation.manageData({
              name: "RECON local login",
              value: randomUUID(),
            }),
          )
          .setTimeout(180)
          .build();
        challenges.set(id(tx), Date.now() + 180000);
        return res.json({ xdr: tx.toXDR() });
      }
      if (action === "login") {
        const tx = fromXdr(signed);
        if (
          !(challenges.get(id(tx)) > Date.now()) ||
          !Keypair.fromPublicKey(tx.source).verify(
            tx.hash(),
            tx.signatures[0].signature,
          )
        )
          throw Error("Invalid login signature");
        challenges.delete(id(tx));
        const token = tx.source + "." + randomUUID();
        sessions.set(token, {
          address: tx.source,
          until: Date.now() + 3600000,
        });
        return res.json({ token });
      }
      const token = req.headers.authorization,
        demo = /^demo-[\da-f-]{32,36}$/.test(token),
        session = sessions.get(token);
      const sender = demo
        ? token
        : session?.until > Date.now()
          ? session.address
          : null;
      if (action === "logout") {
        sessions.delete(token);
        return res.json({ ok: true });
      }
      if (!sender) throw Error("Reconnect your wallet.");
      if (action === "submit" && !demo) {
        const tx = fromXdr(signed);
        const pending = db
          .prepare(
            "SELECT * FROM payments WHERE sender=? AND hash=? AND status='Pending'",
          )
          .get(sender, id(tx));
        if (
          !pending ||
          tx.source !== sender ||
          !Keypair.fromPublicKey(sender).verify(
            tx.hash(),
            tx.signatures[0].signature,
          )
        )
          throw Error("Unexpected transaction");
        try {
          const result = await server.submitTransaction(tx);
          if (result.successful) ledger.confirm(sender, id(tx));
        } catch {
          await reconcile(sender);
        }
        return res.json({ ok: true });
      }
      if (!demo) await reconcile(sender);
      const history = ledger.history(sender);
      const book = workspace(db, sender, history);
      if (action === "map") return res.json(mapFile(csv, req.body.mapping));
      if (action === "saveContacts") {
        const parsed = parseCSV(csv);
        const put = db.prepare("INSERT OR IGNORE INTO contacts VALUES(?,?,?)");
        for (const row of parsed) put.run(sender, row.wallet, row.name);
        return res.json({ ok: true });
      }
      if (action === "contact") {
        book.contact(req.body);
        return res.json({ ok: true });
      }
      if (action === "run") return res.json(book.get(req.body.id));
      if (action === "interrupt" && demo) {
        book.event(book.get(req.body.id).id, "Simulated interruption");
        return res.json({ ok: true });
      }
      if (action === "receipt") {
        const payment = history.find(
          (p) => p.ref === req.body.ref && p.status === "Confirmed",
        );
        if (!payment) throw Error("Only confirmed payments have receipts.");
        const result = await verify(
          server,
          sender,
          history,
          [payment],
          demo,
          issuer,
        );
        const file = await certificate(
          { payroll: payment.payroll, cents: payment.cents, id: payment.ref },
          result,
          sender,
          demo,
          true,
        );
        return res
          .type("application/pdf")
          .attachment("RECON-receipt.pdf")
          .send(file);
      }
      if (action === "reject" && demo) {
        const item = book.get(req.body.id);
        book.event(item.id, "Simulated rejection · no payments sent");
        return res.json({ ok: true });
      }
      if (action === "verify" || action === "certificate") {
        const run = req.body.id ? book.get(req.body.id) : null;
        const selected = parseCSV(run?.csv || csv);
        const result = await verify(
          server,
          sender,
          history,
          ledger.review(sender, selected),
          demo,
          issuer,
        );
        if (run)
          book.event(
            run.id,
            (demo ? "Simulation checked" : "Stellar verification") +
              " · " +
              result.matched +
              " of " +
              selected.length +
              " matched",
          );
        if (action === "certificate") {
          if (!run) throw Error("Select a saved payroll.");
          const file = await certificate(run, result, sender, demo);
          return res
            .type("application/pdf")
            .attachment("RECON-audit.pdf")
            .send(file);
        }
        return res.json(result);
      }
      if (action === "review") {
        const parsed = parseCSV(csv);
        const rows = ledger.review(sender, parsed, !req.body.silent);
        const n = rows.filter((r) => r.status === "Ready").length;
        const valid =
          typeof payroll === "string" &&
          payroll.trim() &&
          payroll.length <= 60 &&
          !rows.some((r) => r.status === "Conflict");
        const currentId = book.identity(parsed);
        const comparison = req.body.silent
          ? null
          : compare(
              book
                .list()
                .filter(
                  (r) => r.id !== currentId || r.id === req.body.baseline,
                ),
              rows,
              req.body.baseline,
              payroll,
            );
        const id = valid ? book.save(payroll, parsed) : null;
        if (
          id &&
          !req.body.silent &&
          rows.some((r) => r.status === "Confirmed") &&
          n
        )
          book.event(id, "Reopened · " + n + " remaining");
        const checks = req.body.silent
          ? []
          : await health(rows, sender, demo, (a) => load(server, a), trust);
        return res.json({
          id,
          rows,
          count: n,
          health: checks,
          comparison,
          flags: anomalies(rows, comparison),
          warnings: risks(rows, history),
        });
      }
      let account,
        balance = 10000 - history.reduce((sum, r) => sum + r.cents, 0) / 100,
        warning = "";
      if (!demo) {
        try {
          account = await load(server, sender);
          const line = trust(account);
          balance = Number(line.balance) - Number(line.selling_liabilities);
        } catch (e) {
          warning = e.message;
          balance = null;
        }
      }
      if (action === "state")
        return res.json({
          runs: book
            .list()
            .map(({ csv, events, ...run }) => ({ ...run, latest: events[0] })),
          contacts: db
            .prepare(
              "SELECT wallet,name FROM contacts WHERE sender=? ORDER BY name COLLATE NOCASE",
            )
            .all(sender),
          sample: demo ? fixture : "name,wallet,reference,amount\n",
          history,
          balance,
          warning,
          sender,
          blocks: db
            .prepare("SELECT * FROM blocks WHERE sender=? ORDER BY time DESC")
            .all(sender),
        });
      if (action !== "prepare") throw Error("Unknown action");
      const rows = ledger.review(sender, parseCSV(csv));
      const ready = rows.filter((r) => r.status === "Ready");
      const test = req.body.testInterruption === true;
      if (test && (ready.length <= 5 || ready.length !== rows.length))
        throw Error(
          "Start the interruption test with at least six unpaid recipients.",
        );
      const batch = test ? ready.slice(0, 5) : ready;

      if (
        JSON.stringify(req.body.expected) !==
        JSON.stringify(batch.map((r) => r.ref))
      )
        throw Error("Payroll changed. Review the remaining payments again.");
      if (!batch.length) return res.json({ count: 0 });
      if (
        !payroll?.trim() ||
        payroll.length > 60 ||
        rows.some((r) => ["Conflict", "Pending"].includes(r.status))
      )
        throw Error("Resolve conflicts or pending payments first.");
      if (warning) throw Error(warning);
      if (
        ready.reduce((s, r) => s + r.cents, 0) >
        Math.floor(balance * 100 + 1e-8)
      )
        throw Error("Insufficient USDC");
      const warnings = risks(rows, history);
      if (
        warnings.length &&
        JSON.stringify(warnings) !== JSON.stringify(req.body.ack)
      )
        throw Error(
          "Review possible duplicates and confirm before continuing.",
        );
      const checks = await health(
        rows,
        sender,
        demo,
        (a) => load(server, a),
        trust,
      );
      if (checks.some((c) => !c.ok))
        throw Error("Wallet check failed. Review this payroll again.");
      const currentId = book.identity(parseCSV(csv));
      const comparison = compare(
        book
          .list()
          .filter((r) => r.id !== currentId || r.id === req.body.baseline),
        rows,
        req.body.baseline,
        payroll,
      );
      const flags = anomalies(rows, comparison);
      if (
        flags.length &&
        JSON.stringify(flags) !== JSON.stringify(req.body.flagAck)
      )
        throw Error("Review the flagged rows before approving.");
      const runId = book.save(payroll, parseCSV(csv));
      if (demo) {
        const hash = randomUUID();
        ledger.reserve(sender, batch, hash, payroll);
        ledger.confirm(sender, hash);
        return res.json({ count: batch.length });
      }
      const b = builder(account, String(await server.fetchBaseFee()));
      for (const row of batch)
        b.addOperation(
          Operation.payment({
            destination: row.wallet,
            asset,
            amount: (row.cents / 100).toFixed(2),
          }),
        );
      const tx = b
        .addMemo(Memo.text("RECON " + randomUUID().slice(0, 16)))
        .setTimeout(180)
        .build();
      ledger.reserve(
        sender,
        batch,
        id(tx),
        payroll,
        Number(tx.timeBounds.maxTime) * 1000,
      );
      book.event(
        runId,
        "Awaiting wallet approval · " + batch.length + " payments",
      );
      res.json({
        xdr: tx.toXDR(),
        count: batch.length,
        fee: Number(tx.fee) / 1e7,
      });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  };
  Object.assign(api.locals, { db, sessions, challenges });
  api.post("/api/:action", api.locals.handle);
  return api;
}

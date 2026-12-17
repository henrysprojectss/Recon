import { app, fromXdr } from "../app.js";
import * as blob from "@vercel/blob";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const action = new URL(req.url, "https://localhost").pathname
    .split("/")
    .pop();
  if (
    req.method !== "POST" ||
    req.headers["content-type"]?.split(";")[0] !== "application/json" ||
    req.headers.origin !== "https://" + req.headers.host
  )
    return res.status(403).json({ error: "Invalid request" });
  if (Buffer.byteLength(JSON.stringify(req.body ?? null)) > 153600)
    return res.status(413).json({ error: "File too large" });
  let reply;
  try {
    reply = await run(action, req.body, req.headers, blob);
  } catch (e) {
    console.error("Storage request failed", e.name);
    return res.status(503).json({
      error: "Could not save progress. Refresh to check payment status.",
    });
  }
  if (reply.file)
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="' + reply.file + '"',
    );
  if (reply.mime) res.setHeader("Content-Type", reply.mime);
  return res.status(reply.code)[reply.file ? "send" : "json"](reply.data);
}

export async function run(action, body, headers, store) {
  const token = headers.authorization || "";
  let key;
  try {
    key =
      action === "challenge"
        ? body.address
        : action === "login"
          ? fromXdr(body.signed).source
          : token.split(".")[0];
  } catch {}
  const invalid = { code: 400, data: { error: "Reconnect your wallet." } };
  if (
    typeof key !== "string" ||
    !(
      /^G[A-Z2-7]{55}$/.test(key) ||
      (/^demo-[\da-f-]{32,36}$/.test(key) && key === token)
    )
  )
    return invalid;
  const path =
    "ledger/" + createHash("sha256").update(key).digest("hex") + ".sqlite";
  const old = await store.get(path, { access: "private", useCache: false });
  if (old && (!old.blob.etag || old.statusCode !== 200))
    throw Error("Read failed");
  const bytes =
    old && Buffer.from(await new Response(old.stream).arrayBuffer());
  if (old && !bytes.length) throw Error("Empty snapshot");
  const dir = mkdtempSync(tmpdir() + "/recon-"),
    file = dir + "/db";
  try {
    if (bytes) writeFileSync(file, bytes);
    const { db, sessions, challenges, handle } = app(file).locals;
    const reply = {
      code: 200,
      status(n) {
        this.code = n;
        return this;
      },
      type(s) {
        this.mime = s;
        return this;
      },
      attachment(s) {
        this.file = s;
        return this;
      },
      send(data) {
        this.data = data;
      },
      json(data) {
        this.data = data;
      },
    };
    try {
      const saved = db
        .prepare("SELECT value FROM settings WHERE key='auth'")
        .get()?.value;
      if (saved) {
        const auth = JSON.parse(saved);
        for (const [k, v] of auth.sessions) sessions.set(k, v);
        for (const [k, v] of auth.challenges) challenges.set(k, v);
      }
      if (
        !["challenge", "login"].includes(action) &&
        !key.startsWith("demo-") &&
        !sessions.has(token)
      )
        return invalid;
      await handle(
        { params: { action }, body, headers, is: () => true },
        reply,
      );
      if (reply.code !== 200) return reply;
      const auth = JSON.stringify({
        sessions: [...sessions],
        challenges: [...challenges],
      });
      if (saved !== auth)
        db.prepare("INSERT OR REPLACE INTO settings VALUES('auth',?)").run(
          auth,
        );
    } finally {
      db.close();
    }
    const next = readFileSync(file);
    if (!next.equals(bytes || Buffer.alloc(0)))
      await store.put(path, next, {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: !!old,
        ...(old
          ? { ifMatch: old.blob.etag.replace(/^W[/]/, "").replaceAll('"', "") }
          : {}),
        contentType: "application/octet-stream",
      });
    return reply;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

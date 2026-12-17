import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "./app.js";
import { Keypair, TransactionBuilder, Networks } from "@stellar/stellar-sdk";
test("demo isolates history, resumes, logs attempts and refuses fake live access", async (t) => {
  const server = app(":memory:").listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const api = (
    action,
    data = {},
    token = "demo-12345678901234567890123456789012",
  ) =>
    fetch("http://localhost:" + server.address().port + "/api/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json", authorization: token },
      body: JSON.stringify(data),
    }).then((r) => r.json());
  const { sample } = await api("state");
  assert.ok(sample);
  const data = { csv: sample, payroll: "Team" };
  const all = (await api("review", data)).rows.map((r) => r.ref);
  assert.equal(all.length, 12);
  assert.ok(
    (await api("prepare", { ...data, expected: all.slice(0, 5) })).error,
  );
  assert.equal(
    (await api("prepare", { ...data, expected: all }, "demo-" + "b".repeat(36)))
      .count,
    12,
  );
  for (const n of [5, 7, 0]) {
    const review = await api("review", { ...data, silent: true });
    const expected = review.rows
      .filter((r) => r.status === "Ready")
      .slice(0, n)
      .map((r) => r.ref);
    const result = await api("prepare", {
      ...data,
      expected,
      testInterruption: n === 5,
    });
    assert.equal(result.count, n);
    if (n === 5) assert.ok((await api("prepare", { ...data, expected })).error);
  }
  await api("review", data);
  const state = await api("state");
  assert.equal(state.history.length, 12);
  assert.equal(state.blocks.length, 12);
  assert.ok((await api("state", {}, "fake")).error);
  const key = Keypair.random(),
    address = key.publicKey();
  const { xdr } = await api("challenge", { address });
  const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  tx.sign(key);
  const signed = tx.toXDR();
  assert.ok((await api("login", { signed })).token);
  assert.ok((await api("login", { signed })).error);
});
test("health check exposes no payment data and rejects unexpected origins", async (t) => {
  const server = app(":memory:").listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  assert.deepEqual(await (await fetch(url + "/health")).json(), { ok: true });
  const res = await fetch(url + "/api/state", {
    method: "POST",
    headers: {
      origin: "https://invalid.example",
      "content-type": "application/json",
    },
    body: "{}",
  });
  assert.equal(res.status, 400);
});

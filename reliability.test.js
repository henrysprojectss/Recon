import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import {
  Account,
  Keypair,
  TransactionBuilder,
  Networks,
} from "@stellar/stellar-sdk";
import { app } from "./app.js";
const issuer = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
async function fixture(t) {
  const key = Keypair.random(),
    address = key.publicKey(),
    wallet = Keypair.random().publicKey();
  const network = {
    closed: Date.now(),
    outcome: null,
    submits: 0,
    loadAccount: async (id) =>
      Object.assign(new Account(id, "1"), {
        balances: [
          {
            asset_code: "USDC",
            asset_issuer: issuer,
            balance: "10",
            limit: "100",
            selling_liabilities: "0",
            buying_liabilities: "0",
            is_authorized: true,
          },
        ],
      }),
    fetchBaseFee: async () => 100,
    submitTransaction: async () => {
      network.submits++;
      throw Error("Response lost");
    },
    ledgers: () => ({
      order() {
        return this;
      },
      limit() {
        return this;
      },
      call: async () => ({
        records: [{ closed_at: new Date(network.closed).toISOString() }],
      }),
    }),
    transactions: () => ({
      transaction: (hash) => ({
        call: async () => {
          if (!network.outcome) throw { response: { status: 404 } };
          return {
            hash,
            source_account: address,
            successful: true,
            created_at: new Date().toISOString(),
          };
        },
      }),
    }),
    ops: [
      {
        type: "payment",
        source_account: address,
        transaction_successful: true,
        to: wallet,
        amount: "1.0000000",
        asset_code: "USDC",
        asset_issuer: issuer,
      },
    ],
    operations: () => ({
      forTransaction(hash) {
        this.hash = hash;
        return this;
      },
      limit() {
        return this;
      },
      async call() {
        return {
          records: network.ops.map((op) => ({
            ...op,
            transaction_hash: this.hash,
          })),
        };
      },
    }),
  };
  const srv = app(":memory:", network).listen(0, "127.0.0.1");
  t.after(() => srv.close());
  await once(srv, "listening");
  let token = "";
  const api = async (action, data = {}) =>
    (
      await fetch("http://127.0.0.1:" + srv.address().port + "/api/" + action, {
        method: "POST",
        headers: { authorization: token, "content-type": "application/json" },
        body: JSON.stringify(data),
      })
    ).json();
  const sign = (xdr) => {
    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    tx.sign(key);
    return tx.toXDR();
  };
  token = (
    await api("login", {
      signed: sign((await api("challenge", { address })).xdr),
    })
  ).token;
  return {
    api,
    network,
    sign,
    data: {
      payroll: "Team",
      csv: "name,wallet,reference,amount\nJo," + wallet + ",ID,1",
      expected: ["ID"],
    },
    wallet,
  };
}
test("two concurrent approvals reserve one batch and a lost response remains locked until found", async (t) => {
  const { api, data, network, sign, wallet } = await fixture(t);
  const results = await Promise.all([
    api("prepare", data),
    api("prepare", data),
  ]);
  assert.equal(results.filter((x) => x.xdr).length, 1);
  await api("submit", { signed: sign(results.find((x) => x.xdr).xdr) });
  assert.equal((await api("review", data)).rows[0].status, "Pending");
  network.outcome = true;
  assert.equal((await api("review", data)).rows[0].status, "Confirmed");
  assert.equal(network.submits, 1);
  for (const csv of [
    data.csv + "0",
    data.csv.replace(wallet, Keypair.random().publicKey()),
  ])
    assert.equal((await api("review", { csv })).rows[0].status, "Conflict");
  assert.equal((await api("verify", data)).matched, 1);
  network.ops[0].amount = "0.5000000";
  assert.equal((await api("verify", data)).matched, 0);
  network.operations = () => {
    throw Error("Offline");
  };
  assert.equal((await api("verify", data)).rows[0].result, "Unavailable");
});
test("over budget is blocked and unsigned requests only unlock after expiry and absence", async (t) => {
  const { api, data, network } = await fixture(t);
  assert.match(
    (await api("prepare", { ...data, csv: data.csv + "1" })).error,
    /Insufficient/,
  );
  assert.ok((await api("prepare", data)).xdr);
  assert.ok((await api("prepare", data)).error);
  network.closed += 240000;
  assert.ok((await api("prepare", data)).xdr);
  assert.equal(network.submits, 0);
});
test("expired reservation is retained on timeline", async (t) => {
  const { api, data, network } = await fixture(t);
  const { id } = await api("review", data);
  await api("prepare", data);
  network.closed += 240000;
  assert.ok(
    (await api("run", { id })).events.some((e) =>
      e.message.includes("expired"),
    ),
  );
});
test("preflight checks wallets outside the first batch and fails safely", async (t) => {
  const { api, data, network } = await fixture(t);
  const bad = Keypair.random().publicKey();
  const original = network.loadAccount;
  network.loadAccount = async (id) =>
    id === bad ? { balances: [] } : original(id);
  const csv =
    data.csv +
    Array.from(
      { length: 7 },
      (_, i) =>
        "\nName," +
        (i === 6 ? bad : Keypair.random().publicKey()) +
        ",ref" +
        i +
        ",0.01",
    ).join("");
  const review = await api("review", { csv, payroll: "All" });
  assert.equal(review.health.length, 8);
  assert.equal(review.health.filter((r) => !r.ok).length, 1);
  assert.match(
    (
      await api("prepare", {
        csv,
        payroll: "All",
        testInterruption: true,
        expected: ["ID", "ref0", "ref1", "ref2", "ref3"],
      })
    ).error,
    /Wallet check/,
  );
});

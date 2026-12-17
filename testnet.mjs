// Disposable keys stay in memory. Only use Stellar testnet.
import {
  Keypair,
  Networks,
  TransactionBuilder,
  Operation,
  Asset,
  Horizon,
} from "@stellar/stellar-sdk";
import { app } from "./app.js";
import { once } from "node:events";
import assert from "node:assert/strict";
const networkPassphrase = Networks.TESTNET;
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const asset = new Asset(
  "USDC",
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
);
const sender = Keypair.random(),
  address = sender.publicKey();
const recipients = Array.from({ length: 12 }, () => Keypair.random());
async function run() {
  const response = await fetch(
    "https://friendbot.stellar.org/?addr=" + address,
  );
  if (!response.ok)
    throw Error(
      "Friendbot " +
        response.status +
        " " +
        (await response.text()).slice(0, 180),
    );
  console.log("Testnet sender", address);
  const builder = new TransactionBuilder(await horizon.loadAccount(address), {
    networkPassphrase,
    fee: "1000",
  });
  builder.addOperation(Operation.changeTrust({ asset }));
  for (const key of recipients) {
    const destination = key.publicKey();
    builder.addOperation(
      Operation.createAccount({ destination, startingBalance: "3" }),
    );
    builder.addOperation(Operation.changeTrust({ source: destination, asset }));
  }
  builder.addOperation(
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: "5",
      destination: address,
      destAsset: asset,
      destAmount: "1",
      path: [],
    }),
  );
  const setup = builder.setTimeout(180).build();
  setup.sign(sender, ...recipients);
  console.log("Setup", (await horizon.submitTransaction(setup)).hash);
  const local = app(":memory:").listen(0, "127.0.0.1");
  try {
    await once(local, "listening");
    let token = "";
    async function api(action, data = {}) {
      const res = await fetch(
        "http://127.0.0.1:" + local.address().port + "/api/" + action,
        {
          method: "POST",
          headers: { authorization: token, "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      const body = await res.json();
      if (body.error) throw Error(body.error);
      return body;
    }
    const sign = (xdr) => {
      const tx = TransactionBuilder.fromXDR(xdr, networkPassphrase);
      tx.sign(sender);
      return tx.toXDR();
    };
    token = (
      await api("login", {
        signed: sign((await api("challenge", { address })).xdr),
      })
    ).token;
    const csv =
      "name,wallet,reference,amount\n" +
      recipients
        .map((k, i) =>
          ["Tester " + i, k.publicKey(), "test-" + i, "0.01"].join(","),
        )
        .join("\n");
    for (const count of [5, 7, 0]) {
      const { rows } = await api("review", { csv });
      const expected = rows
        .filter((r) => r.status === "Ready")
        .slice(0, count)
        .map((r) => r.ref);
      const result = await api("prepare", {
        csv,
        expected,
        payroll: "Test",
        testInterruption: count === 5,
      });
      assert.equal(result.count, count);
      if (!count) break;
      const signed = sign(result.xdr);
      const hash = Buffer.from(
        TransactionBuilder.fromXDR(signed, networkPassphrase).hash(),
      ).toString("hex");
      await api("submit", { signed });
      console.log("Batch", count, hash);
      const ops = (
        await horizon.operations().forTransaction(hash).limit(20).call()
      ).records;
      assert.equal(ops.length, count);
      ops.forEach((op, i) => {
        assert.equal(op.transaction_successful, true);
        assert.equal(op.to, recipients[(count === 5 ? 0 : 5) + i].publicKey());
        assert.equal(op.asset_issuer, asset.getIssuer());
        assert.equal(op.amount, "0.0100000");
      });
    }
    const state = await api("state");
    assert.equal(
      state.history.filter((x) => x.status === "Confirmed").length,
      12,
    );
    assert.equal(state.balance, 0.88);
    console.log("Verified 12 payments, 0 on retry");
  } finally {
    local.close();
  }
}
run().catch((e) => {
  console.error(e.message, e.response?.data?.extras?.result_codes);
  process.exitCode = 1;
});

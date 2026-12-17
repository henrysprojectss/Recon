import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "./app.js";
import { parseCSV } from "./core.js";
test("mapped CSV, payroll isolation, contacts, warning confirmation and PDF", async (t) => {
  const server = app(":memory:").listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const raw = (action, data = {}, sender = "a") =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/" + action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "demo-" + sender.repeat(32),
      },
      body: JSON.stringify(data),
    });
  const api = async (...args) => (await raw(...args)).json();
  const row = parseCSV((await api("state")).sample)[0];
  const { csv } = await api("map", {
    csv: 'Pay,Employee,Addr,ID,extra\n2,"Jo, Smith",' + row.wallet + ",r1,x",
    mapping: [1, 2, 3, 0],
  });
  assert.ok(csv);
  assert.equal(parseCSV(csv)[0].name, "Jo, Smith");
  const data = { csv, payroll: "Contractors", expected: ["r1"] };
  const review = await api("review", data);
  assert.ok(review.id);
  assert.equal(review.health[0].ok, true);
  assert.equal((await raw("certificate", { id: review.id })).status, 400);
  await api("contact", { name: "Jo", wallet: row.wallet });
  assert.equal((await api("state")).contacts.length, 1);
  assert.equal((await api("prepare", data)).count, 1);
  const next = { ...data, csv: csv.replace("r1", "r2"), expected: ["r2"] };
  const warning = await api("review", next);
  assert.equal(warning.warnings.length, 1);
  assert.ok((await api("prepare", next)).error);
  assert.equal(
    (await api("prepare", { ...next, ack: warning.warnings })).count,
    1,
  );
  const state = await api("state");
  assert.equal(state.runs.length, 2);
  assert.ok(state.runs.every((r) => r.paid === 1));
  assert.equal((await api("state", {}, "b")).runs.length, 0);
  assert.equal((await api("state", {}, "b")).contacts.length, 0);
  assert.equal((await raw("certificate", { id: review.id }, "b")).status, 400);
  const pdf = await raw("certificate", { id: review.id });
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 4)
      .toString(),
    "%PDF",
  );
  assert.ok((await api("run", { id: review.id })).events.length >= 2);
});
test("CSV validation identifies every malformed wallet before approval", () => {
  assert.throws(
    () => parseCSV("name,wallet,reference,amount\nA,bad,r1,1\nB,bad,r2,1"),
    /Row 2.*Row 3/,
  );
});

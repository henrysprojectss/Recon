import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "./app.js";
test("compares revisions, preserves the original and requires acknowledgement", async (t) => {
  const server = app(":memory:").listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const raw = (action, data = {}) =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/" + action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "demo-" + "a".repeat(32),
      },
      body: JSON.stringify(data),
    });
  const api = async (...args) => (await raw(...args)).json();
  const [head, ...lines] = (await api("state")).sample.split("\n");
  const data = {
    csv: [head, ...lines.slice(0, 4)].join("\n"),
    payroll: "Team",
  };
  const original = await api("review", data);
  const edited = {
    ...data,
    csv: [
      head,
      lines[0],
      lines[1].replace(/250$/, "6000"),
      lines[2],
      lines[4].replace(lines[4].split(",")[1], lines[0].split(",")[1]),
    ].join("\n"),
  };
  const review = await api("review", edited);
  assert.equal(review.comparison?.id, original.id);
  assert.deepEqual(
    review.comparison.changes.map((r) => r.kind),
    ["Changed", "Added", "Removed"],
  );
  assert.ok(review.flags.some((f) => f.reason.includes("median")));
  assert.ok(review.flags.some((f) => f.reason.includes("wallet")));
  const request = {
    ack: review.warnings,
    ...edited,
    expected: review.rows.map((r) => r.ref),
  };
  assert.ok((await api("prepare", request)).error);
  const approved = await api("prepare", { ...request, flagAck: review.flags });
  assert.equal(approved.count, 4, approved.error);
  const state = await api("state");
  assert.equal(state.runs.find((r) => r.id === original.id).status, "Conflict");
  const receipt = await raw("receipt", { ref: request.expected[0] });
  assert.equal(receipt.headers.get("content-type"), "application/pdf");
  assert.equal((await raw("receipt", { ref: "unknown" })).status, 400);
});

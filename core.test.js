import test from "node:test";
import assert from "node:assert/strict";
import { Ledger, parseCSV } from "./core.js";
const address = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const header = "name,wallet,reference,amount\n";
const csv =
  header +
  Array.from(
    { length: 12 },
    (_, i) => '"Doe, Jo",' + address + ",PAY-" + i + ",1.25",
  ).join("\n");
test("only seven remain after five confirmations and zero after retry", () => {
  const l = new Ledger(":memory:"),
    rows = parseCSV(csv);
  const ready = () => l.review("A", rows).filter((r) => r.status === "Ready");
  assert.equal(ready().length, 12);
  l.reserve("A", ready().slice(0, 5), "one", "Payroll");
  assert.equal(ready().length, 7);
  l.confirm("A", "one");
  l.reserve("A", ready(), "two", "Payroll");
  l.confirm("A", "two");
  assert.equal(ready().length, 0);
  assert.equal(l.review("B", rows)[0].status, "Ready");
});
test("stale competing reservation rolls back and changed amount conflicts", () => {
  const l = new Ledger(":memory:"),
    [a, b] = parseCSV(csv);
  l.reserve("A", [a], "one", "Payroll");
  assert.throws(() => l.reserve("A", [b, a], "two", "Payroll"));
  assert.deepEqual(
    l.review("A", [a, b]).map((x) => x.status),
    ["Pending", "Ready"],
  );
  assert.equal(l.review("A", [{ ...a, cents: 126 }])[0].status, "Conflict");
});
test("CSV rejects unsafe amounts, repeated references and invalid addresses", () => {
  for (const value of ["-1", "0", "1.111", "1e3"])
    assert.throws(() => parseCSV(header + "Joe," + address + ",a," + value));
  assert.throws(() => parseCSV(csv + "\nJoe," + address + ",PAY-0,3"));
  assert.throws(() => parseCSV(header + "Joe,invalid,a,1"));
  assert.equal(parseCSV(csv)[0].cents, 125);
});

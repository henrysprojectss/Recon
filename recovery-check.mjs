import { chromium } from "playwright-core";
import { app } from "./app.js";
import assert from "node:assert/strict";
const server = app(":memory:").listen(4183, "127.0.0.1");
const b = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1366, 375]) {
    const p = await b.newPage({ viewport: { width, height: 850 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(4000);
    await p.goto("http://127.0.0.1:4183");
    async function click(a) {
      const root = (await p.locator("dialog[open]").count())
        ? "dialog "
        : "main ";
      await p
        .locator(root + '[data-action^="' + a + '"]')
        .first()
        .click();
      await p.locator("body:not(.busy)").waitFor();
    }
    await click("demo");
    await click("Recovery");
    await click("scenario:reject");
    await p.getByText("Approval declined", { exact: true }).waitFor();
    await click("close");
    await click("Recovery");
    await click("scenario:drop");
    await click("recover");
    await click("Recovery");
    await click("continue:");
    await p.getByText("Simulate 7 payments", { exact: true }).waitFor();
    await click("close");
    await click("Recovery");
    await click("scenario:duplicate");
    await p.getByText("All payments confirmed.", { exact: false }).waitFor();
    assert.equal(await p.locator("dialog [data-action=send]").count(), 0);
    await click("receipt:");
    const file = p.waitForEvent("download");
    await click("share:");
    assert.equal((await file).suggestedFilename(), "RECON-receipt.pdf");
    await click("close");
    await click("Payrolls");
    await click("run:");
    await click("compare:");
    await p
      .locator("#file")
      .setInputFiles({
        name: "revised.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(
          "name,wallet,reference,amount\nJo,GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5,DEC-101,10",
        ),
      });
    await p.locator(".comparison").waitFor();
    assert.equal(await p.locator("dialog [data-action=send]").count(), 0);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    console.log("Recovery passed", width);
    await p.close();
  }
} finally {
  await b.close();
  server.close();
}

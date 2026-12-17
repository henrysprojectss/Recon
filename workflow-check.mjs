import { chromium } from "playwright-core";
import { app } from "./app.js";
import assert from "node:assert/strict";
const server = app(":memory:").listen(4182, "127.0.0.1");
const b = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1366, 390]) {
    const p = await b.newPage({ viewport: { width, height: 840 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(3500);
    await p.goto("http://127.0.0.1:4182");
    async function act(a) {
      await p
        .locator('[data-action="' + a + '"]:visible')
        .first()
        .click();
      await p.locator("body:not(.busy)").waitFor();
    }
    await act("demo");
    await act("new");
    const wallet = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
    await p.locator("#file").setInputFiles({
      name: "pay.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Pay,Employee,Destination,ID,Other\n2,Jo," + wallet + ",r1,note",
      ),
    });
    await p.locator("#map-1-trigger").click();
    await p
      .locator("#map-1-options button")
      .filter({ hasText: "Destination" })
      .click();
    await act("map");
    await p
      .getByText("1 of 1 wallets ready", { exact: false })
      .first()
      .waitFor();
    await act("saveContacts");
    await act("send");
    await p.locator("dialog [data-action=verify]").click();
    const download = p.waitForEvent("download");
    await p.locator("dialog [data-action^=certificate]").click();
    assert.equal((await download).suggestedFilename(), "RECON-audit.pdf");
    await p.keyboard.press("Escape");
    await act("Payrolls");
    await p.locator(".run-row").first().click();
    await p.getByText("Timeline", { exact: true }).waitFor();
    await act("close");
    await act("Recipients");
    await p.locator(".person input[type=checkbox]").first().check();
    await act("compose");
    await p.locator("#group").fill("Second payroll");
    await p.locator(".amount").fill("2");
    await p.locator(".reference").fill("r2");
    await act("composeReview");

    await p.locator("#ack").waitFor();
    assert.ok(await p.locator("dialog [data-action=send]").isDisabled());
    await p.locator("#ack").check();
    assert.ok(await p.locator("dialog [data-action=send]").isEnabled());
    await act("close");
    await act("alerts");
    await act("close");
    await act("help");
    assert.deepEqual(errors, []);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log("Workspace passed", width);
    await p.close();
  }
} finally {
  await b.close();
  server.close();
}

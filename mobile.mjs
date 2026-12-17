import { chromium } from "playwright-core";
import { app } from "./app.js";
import assert from "node:assert/strict";
const server = app(":memory:").listen(4176, "127.0.0.1");
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [320, 390, 768, 1110]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: true,
    });
    page.setDefaultTimeout(4000);
    const click = async (a) => {
      if (a === "split") return page.locator("#split").check();
      await page
        .locator('[data-action="' + a + '"]:visible')
        .first()
        .tap();
      await page.waitForSelector("body:not(.busy)");
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        width + " overflow after " + a,
      );
    };
    await page.goto("http://127.0.0.1:4176");
    for (const a of [
      "demo",
      "new",
      "use",
      "split",
      "send",
      "recover",
      "resume",
      "send",
      "retry",
    ])
      await click(a);
    assert.equal(await page.locator("dialog [data-action=send]").count(), 0);
    await click("close");
    await click("verify");
    await page.getByText("12 of 12 matched").waitFor();
    await click("close");
    await click("Transactions");
    await page.locator("summary").tap();
    await page.locator("details button").first().tap();
    await page.getByText("Payment receipt").waitFor();
    await page.close();
    console.log("Verified touch flow", width);
  }
} finally {
  await browser.close();
  server.close();
}

import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { app } from "./app.js";
const server = app(":memory:").listen(4180, "127.0.0.1");
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1440, 1024, 820, 390, 768, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: width === 1440 ? "no-preference" : "reduce",
    });
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("http://127.0.0.1:4180");
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator(".home h1").count(), 1);
    assert.equal(await page.locator("#workflow details").count(), 4);
    if (width < 800) await page.getByRole("button", { name: "Menu" }).click();
    await page.locator('.home header a[href="#workflow"]').first().click();
    await page.locator("#workflow summary").nth(2).click();
    await page.locator('#workflow [data-stage="2"]').waitFor();
    assert.equal(await page.locator("#workflow details[open]").count(), 1);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    if (width < 800)
      assert.equal(
        await page.locator(".home header button[aria-expanded=true]").count(),
        0,
      );
    await page.locator("#csv-guide a[download]").first().waitFor();
    await page.locator('.home header [data-action="demo"]').click();
    await page.locator(".graph").waitFor();
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Landing passed", width);
  }
} finally {
  await browser.close();
  server.close();
}

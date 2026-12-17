import { chromium } from "playwright-core";
import { app } from "./app.js";
const s = app(":memory:").listen(4174, "127.0.0.1");
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  p.setDefaultTimeout(3000);
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:4174");
  const click = (text) => p.getByText(text, { exact: true }).first().click();
  await p.locator("#csv-guide a[download]").waitFor();
  await p.setViewportSize({ width: 390, height: 850 });
  if (await p.evaluate(() => document.body.scrollWidth > 390))
    throw Error("Landing overflow");
  await p.setViewportSize({ width: 1400, height: 900 });
  const check = await b.newPage();
  await check.route("**/api/state", (route) => {
    const now = Date.now();
    const history = [10, 11, 12, 6, 7, 8, 9, 1, 2, 3, 4, 5].map((n) => ({
      name: "Test recipient " + n,
      ref: "TEST-" + n,
      cents: 1,
      time: n > 5 ? now : now - 1,
      hash: n > 5 ? "second" : "first",
      status: "Confirmed",
    }));
    return route.fulfill({
      json: {
        sender: "demo",
        balance: 219.88,
        history,
        blocks: history.map(({ ref, time }) => ({ ref, time })),
      },
    });
  });
  await check.goto("http://127.0.0.1:4174");
  await check.getByText("Try demo", { exact: true }).first().click();
  const height = await check
    .locator(".plot path[stroke]")
    .evaluate((el) => el.getBBox().height);
  const feed = await check.locator(".feed").allTextContents();
  await check.locator("nav button").last().click();
  await check.locator("summary").click();
  const duplicates = await check.locator("details button").allTextContents();
  console.log({ height, first: feed[0], blocked: duplicates[0] });
  if (
    height < 120 ||
    ![6, 7, 8, 9, 10, 11, 12].every(
      (n, i) =>
        feed[i].includes("recipient " + n) &&
        duplicates[i].includes("TEST-" + n + " "),
    )
  )
    throw Error("Small payroll display regression");
  await check.close();
  await click("Try demo");
  await p.locator("#period-trigger").click();
  await p.getByRole("option", { name: "Last 30 days" }).click();
  await p.locator("#period-trigger").filter({ hasText: "30 days" }).waitFor();
  await p.getByRole("button", { name: "Profile" }).click();
  await p.locator("dialog").waitFor();
  await p.keyboard.press("Escape");
  await click("New payroll");
  await click("Use sample payroll");
  await p.getByText("Simulate 12 payments", { exact: true }).waitFor();
  await p.locator("#split").check();
  await click("Simulate 5 payments");
  await click("Reconnect");
  await p.reload();
  await click("Resume payroll");
  await click("Simulate 7 payments");
  await p.locator("dialog [data-action=verify]").click();
  await p.getByText("12 of 12 matched", { exact: false }).first().waitFor();
  await p.keyboard.press("Escape");
  await p.getByText("12 of 12 paid", { exact: false }).first().waitFor();
  await p.locator("nav button").last().click();
  await p.locator("summary").click();
  await p.locator("#search").fill("DEC-112");
  if ((await p.locator("article section tbody tr:visible").count()) !== 1)
    throw Error("Search failed");
  await p.locator("nav button").first().click();
  await p.locator(".gauge").waitFor();
  await p.setViewportSize({ width: 390, height: 850 });
  if (await p.evaluate(() => document.body.scrollWidth > 390))
    throw Error("Overflow");
} finally {
  await b.close();
  s.close();
}

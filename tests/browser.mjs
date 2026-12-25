import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 680 },
    colorScheme: "light",
    locale: "uk-UA",
  });
  page.setDefaultTimeout(8000);
  await page.goto(process.env.GAME_URL || "http://localhost:3000/");
  const check = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await check();
  await page.getByRole("button", { name: "Перемкнути тему" }).click();
  await page.getByText("EN", { exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Rules" }).click();
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.getByText("UA", { exact: true }).click();
  await page.selectOption("#preset", "advanced");
  for (const id of ["combo", "drawUntil", "stacking"])
    assert.equal(await page.locator("#" + id).inputValue(), "on");
  await page.selectOption("#drawUntil", "off");
  assert.equal(await page.locator("#preset").inputValue(), "custom");
  await page.fill("input", "Demo");
  await page.click(".primary");
  const guest = await browser.newPage({ locale: "uk-UA" });
  await guest.goto(page.url());
  await guest.fill("input", "Guest");
  await guest.click(".primary");
  await page.locator(".people div").nth(1).waitFor();
  for (let i = 2; i < 8; i++) {
    await page.getByText("Додати бота").click();
    await page.locator(".people div").nth(i).waitFor();
  }
  await page.click(".primary");
  await guest.locator(".hand").waitFor();
  assert.equal(await guest.locator(".hand button").count(), 7);
  await page.reload();
  await page.locator(".hand").waitFor();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [430, 932],
    [1280, 678],
    [1024, 600],
    [844, 390],
    [568, 320],
    [1366, 630],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await check();
    const bounds = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      bottom: document.querySelector(".actions").getBoundingClientRect().bottom,
    }));
    assert.ok(
      bounds.height <= height && bounds.bottom <= height,
      JSON.stringify({ width, height, bounds }),
    );
    assert.equal(await page.locator(".people div").count(), 8);
  }
  await page.click(".back");
  await guest.locator(".back:enabled").waitFor();
  assert.equal(await page.locator(".hand button").count(), 8);
  console.log(
    "Browser passed: invite, eight seats, reload, theme, viewport sizes and turn sync",
  );
} finally {
  await browser.close();
}

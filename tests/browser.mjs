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
  await page.getByRole("button", { name: "Приватність" }).click();
  await page.locator("footer dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Перемкнути тему" }).click();
  await page.getByText("EN", { exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "Privacy" }).click();
  await page.locator("footer dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Rules" }).click();
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.getByText("UA", { exact: true }).click();
  await page.selectOption("#preset", "advanced");
  for (const id of ["combo", "drawUntil", "stacking"])
    assert.equal(await page.locator("#" + id).inputValue(), "on");
  await page.selectOption("#drawUntil", "off");
  await page.selectOption("#stacking", "escalating");
  assert.equal(await page.locator("#preset").inputValue(), "custom");
  await page.fill("input", "Demo");
  await page.click(".primary");
  const guest = await browser.newPage({ locale: "uk-UA" });
  await guest.goto(page.url());
  await guest.fill("input", "Guest");
  await guest.click(".primary");
  await guest.locator(".room-settings").getByText("Зі збільшенням").waitFor();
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
  await page.locator(".hand button").nth(7).waitFor();
  if (await page.locator(".back").isEnabled()) {
    assert.equal(await page.locator(".hand button:enabled").count(), 1);
    await page.click(".back");
  }
  await guest.locator(".back:enabled").waitFor();
  assert.equal(await page.locator(".hand button").count(), 8);
  const practice = await browser.newPage({
    viewport: { width: 375, height: 667 },
  });
  const demo = {
    id: "practice",
    key: "demo",
    me: 0,
    turn: 0,
    rev: 1,
    dir: 1,
    left: 28,
    phase: "play",
    pending: 0,
    players: [
      { name: "Alex", avatar: 1, count: 7 },
      { name: "Kim", avatar: 2, count: 7 },
    ],
    hand: [7, 1, 2, 3, 4, 5, 6],
    top: 0,
    activeColor: 0,
    note: "",
  };
  await practice.addInitScript(() =>
    localStorage.setItem("wild-deck:practice", "demo"),
  );
  await practice.route("**/api", (route) => route.fulfill({ json: demo }));
  await practice.goto(new URL("/?room=practice", page.url()).href);
  await practice.locator(".turn-wheel").waitFor();
  const first = practice.locator(".hand button").first();
  const pile = practice.locator(".table > .card");
  const move = practice.waitForRequest(
    (r) => r.url().endsWith("/api") && r.postDataJSON().action === "move",
    { timeout: 5000 },
  );
  await first.dragTo(pile);
  assert.deepEqual((await move).postDataJSON().ids, [7]);
  assert.equal(await practice.locator(".drag-card").count(), 0);
  console.log(
    "Browser passed: invite, eight seats, reload, theme, viewport sizes and turn sync",
  );
} finally {
  await browser.close();
}

import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      hasTouch: touch,
      viewport: { width: touch ? 320 : 598, height: touch ? 568 : 670 },
      colorScheme: touch ? "dark" : "light",
    });
    page.setDefaultTimeout(3500);
    const state = {
      id: "test",
      key: "test",
      me: 0,
      turn: 0,
      phase: "play",
      combo: true,
      pending: 0,
      dir: 1,
      left: 28,
      players: [
        { name: "Host", avatar: 0, count: 7 },
        { name: "Guest", avatar: 1, count: 7 },
      ],
      rev: 1,
      hand: [1, 13, 3, 144, 7, 8, 10],
      top: 0,
      activeColor: 0,
      note: "",
    };
    const moves = [];
    await page.addInitScript(() =>
      localStorage.setItem("wild-deck:test", "test"),
    );
    await page.route("**/api", async (route) => {
      const body = route.request().postDataJSON();
      if (body.action === "move") {
        moves.push(body.ids);
        if (moves.length === 2) {
          state.top = body.ids[0];
          state.hand = state.hand.slice(1);
        }
        state.rev++;
      }
      await route.fulfill({ json: state });
    });
    await page.goto(
      new URL("/?room=test", process.env.GAME_URL || "http://localhost:3000/")
        .href,
    );
    await page.locator(".hand").waitFor();
    await page.locator(".rules").click();
    for (const i of [1, 2, 0]) {
      await page.locator(".guide-nav button").nth(i).click();
      const geometry = await page.locator("dialog").evaluate((d) => {
        const css = getComputedStyle(d);
        return [
          css.overflowY,
          css.borderTopLeftRadius,
          css.borderTopRightRadius,
          d.getBoundingClientRect().bottom <= innerHeight,
        ];
      });
      assert.deepEqual(geometry, ["hidden", "26px", "26px", true]);
    }
    if (process.env.PREVIEW)
      await page.screenshot({
        path: process.env.PREVIEW + "/" + (touch ? "dark" : "light") + ".png",
      });
    await page.locator(".guide-head button").click();
    const first = page.locator("[data-card='1']");
    const second = page.locator("[data-card='13']");
    const tap = async (el) => (touch ? el.tap() : el.click());
    await tap(first);
    assert.equal(await first.getAttribute("aria-pressed"), "true");
    await tap(second);
    assert.equal(moves.length, 0);
    await page.click(".actions .primary");
    await page.waitForSelector("[data-card='1'][aria-pressed='false']");
    assert.deepEqual(moves, [[1, 13]]);
    if (touch) {
      // A real double tap stays at one point while the selected card lifts.
      const box = await first.boundingBox();
      const x = Math.round(box.x + box.width / 2),
        y = Math.round(box.y + box.height / 2);
      await page.touchscreen.tap(x, y);
      await page.touchscreen.tap(x, y);
    } else await first.dblclick();
    await first.waitFor({ state: "detached" });
    assert.deepEqual(moves, [[1, 13], [1]]);
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .some(
          (a) =>
            a.effect?.target?.classList.contains("drag-card") &&
            a.effect.getTiming().duration >= 900,
        ),
    );
    await page.locator(".drag-card").first().waitFor({ state: "detached" });
    console.log("Guide and controls passed", touch ? "touch" : "mouse");
  }
} finally {
  await browser.close();
}

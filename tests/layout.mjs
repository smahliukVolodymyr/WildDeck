import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const url = process.env.GAME_URL || "http://localhost:3000";
  await page.goto(url);
  await page.locator(".site-footer").waitFor();
  for (const [width, height] of [
    [768, 1024],
    [1024, 600],
    [1280, 640],
    [1366, 768],
    [1440, 822],
    [1536, 864],
    [1707, 912],
    [1920, 1080],
    [2560, 1440],
    [3200, 1800],
  ]) {
    await page.setViewportSize({ width, height });
    const sizes = await page.evaluate(() => ({
      bottom: document.querySelector(".site-footer").getBoundingClientRect()
        .bottom,
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    assert.ok(
      Math.abs(sizes.bottom - height) < 1 &&
        sizes.scrollHeight <= height &&
        sizes.scrollWidth <= width,
      JSON.stringify({ width, height, ...sizes }),
    );
  }
  console.log("Home footer and viewport passed at 10 sizes");
  await page.addInitScript(() =>
    localStorage.setItem("wild-deck:demo", "demo"),
  );
  const game = {
    me: 0,
    players: Array.from({ length: 7 }, (_, i) => ({
      avatar: i,
      name: "W".repeat(17) + i,
      count: 14,
    })),
    id: "demo",
    key: "demo",
    top: 10,
    activeColor: 0,
    phase: "play",
    combo: true,
    stacking: true,
    drawUntil: true,
    turn: 1,
    left: 26,
    dir: 1,
    rev: 1,
    pending: 0,
    callSeat: 1,
    note: "Demo",
  };
  await page.route("**/api", (r) => r.fulfill({ json: game }));
  for (const count of [2, 24]) {
    game.hand = Array.from({ length: count }, (_, i) => i);
    await page.goto(new URL("/?room=demo", url).href);
    await page.locator(".hand button").first().waitFor();
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [430, 932],
      [598, 670],
      [768, 1024],
      [844, 390],
      [1280, 678],
      [1536, 855],
      [1707, 912],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(async () => {
        const row = document.querySelector(".hand");
        const frame = () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
        await frame();
        const title = document.querySelector(".turn-title");
        if (
          document.documentElement.scrollWidth > innerWidth ||
          title.scrollWidth > title.clientWidth + 1 ||
          document.querySelector(".people").scrollWidth > innerWidth
        )
          throw Error("Long nickname overflow at " + innerWidth);
        const rect = (el) => el.getBoundingClientRect();
        const actions = document.querySelector(".actions");
        const box = rect(row);
        const offset = async (x) => {
          row.scrollLeft = x;
          await frame();
          const cards = Array.from(row.children, rect).filter(
            (r) => r.right > box.left + 1 && r.left < box.right - 1,
          );
          return [cards[0].left - box.left, box.right - cards.at(-1).right];
        };
        const start = await offset(0),
          end = await offset(row.scrollWidth);
        return {
          start,
          end,
          center:
            Math.abs(
              rect(actions).left + rect(actions).right - box.left - box.right,
            ) / 2,
          bottom: rect(actions).bottom,
          scrollHeight: document.documentElement.scrollHeight,
        };
      });
      const [l, r] = result.start,
        [a, b] = result.end;
      assert.ok(
        Math.max(
          Math.abs(l - r),
          Math.abs(a - b),
          Math.abs(l - b),
          result.center,
        ) < 1.2 &&
          result.bottom <= height &&
          result.scrollHeight <= height,
        JSON.stringify({ width, count, ...result }),
      );
    }
  }
  console.log(
    "Symmetry passed: 2 and 24 cards, both scroll ends, 11 viewport sizes",
  );
} finally {
  await browser.close();
}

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
    const colors = [];
    await page.addInitScript(() =>
      localStorage.setItem("wild-deck:test", "test"),
    );
    await page.route("**/api", async (route) => {
      const body = route.request().postDataJSON();
      if (body.action === "move") {
        moves.push(body.ids);
        if (body.ids[0] === 11) {
          state.choosingColor = true;
          state.colorCount = body.ids.length;
          state.top = body.ids.at(-1);
          state.hand = state.hand.filter((c) => !body.ids.includes(c));
        }
        if (moves.length === 2) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          state.top = body.ids[0];
          state.hand = state.hand.slice(1);
        }
        state.rev++;
      }
      if (body.action === "color") {
        colors.push(body.chosenColor);
        state.choosingColor = false;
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
    await page.locator(".drag-card").first().waitFor();
    assert.equal(await first.count(), 1);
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

    state.hand = [11, 23, 35, 47, 1, 2];
    state.rev++;
    await page.reload();
    const picker = page.locator(".color-picker");
    for (const card of [11, 23, 35, 47]) {
      const el = page.locator("[data-card='" + card + "']");
      await el.evaluate((e) => e.scrollIntoView({ inline: "center" }));
      await tap(el);
      assert.equal(await el.getAttribute("aria-pressed"), "true");
      assert.equal(await picker.count(), 0);
    }
    await tap(page.locator(".actions .primary"));
    await picker.waitFor();
    assert.deepEqual(moves.at(-1), [11, 23, 35, 47]);
    await page.reload();
    await tap(page.locator("[data-color='2']"));
    await picker.waitFor({ state: "detached" });
    assert.deepEqual(colors, [2]);
    state.hand = [11, 1, 2];
    state.rev++;
    await page.reload();
    const wild = page.locator("[data-card='11']");
    if (touch) {
      await wild.tap();
      await wild.tap();
    } else await wild.dblclick();
    await picker.waitFor();
    assert.deepEqual(moves.at(-1), [11]);

    assert.match(
      await page.locator(".people b").last().getAttribute("title"),
      /Guest.*7/,
    );
    assert.equal(
      await page.locator(".turn-title [title],.turn-wheel[title]").count(),
      0,
    );
    for (const me of [0, 1]) {
      Object.assign(state, {
        phase: "win",
        turn: 1,
        me,
        choosingColor: false,
        rev: state.rev + 1,
      });
      await page.goto(new URL("/?room=test", page.url()).href);
      await page.locator(".winner").waitFor();
      assert.equal(
        await page
          .locator(".winner")
          .evaluate((el) => el.closest("[title]") === null),
        true,
      );
      assert.equal(
        await page.locator(".actions .primary").count(),
        me === 0 ? 1 : 0,
      );
      await tap(page.locator(".actions button").first());
      await page.locator("#preset").waitFor();
      assert.equal(new URL(page.url()).search, "");
    }
    console.log("Guide and controls passed", touch ? "touch" : "mouse");
  }
} finally {
  await browser.close();
}

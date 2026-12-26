import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { Room, player } from "@wild-deck/game";
import { dispatch } from "../apps/web/server/game";
import { registerRoom } from "../apps/web/server/rooms";
import { base } from "./api.mjs";

async function run() {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  const failures: unknown[] = [];
  try {
    for (const [width, height, language] of [
      [1366, 650, "uk"],
      [1920, 1080, "en"],
      [320, 568, "uk"],
      [390, 844, "en"],
    ] as const) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: width < 500,
      });
      page.setDefaultTimeout(5500);
      const room = new Room();
      const host = player("Host", 0);
      room.add(host);
      room.add(player("Бот 1", 1, true));
      room.add(player("Бот 2", 2, true));
      const id = registerRoom(room, Date.now());
      await page.addInitScript(
        ({ id, key, language }) => {
          localStorage.setItem("wild-deck:" + id, key);
          localStorage.setItem("wild-deck-language", language);
        },
        { id, key: host.key, language },
      );
      await page.route("**/api", (route) => {
        const body = route.request().postDataJSON();
        const result = dispatch(body, "127.0.0.1", () => {});
        assert.equal(result.status, 200);
        return route.fulfill({
          status: result.status,
          json: { ...result.data, live: false },
        });
      });
      const check = async (selector: string, group = selector) => {
        const button = page.locator(selector);
        await button.waitFor();
        await button.scrollIntoViewIfNeeded();
        await page.mouse.move(0, 0);
        const boxes = () =>
          page.locator(group).evaluateAll((els) =>
            els.map((el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              return [x, y, width, height];
            }),
          );
        await page.waitForTimeout(300);
        const before = await boxes();
        await button.hover();
        await page.waitForTimeout(300);
        const after = await boxes();
        if (JSON.stringify(before) !== JSON.stringify(after))
          failures.push({ width, selector, before, after });
        assert.ok(after.every(([x, , w]) => x >= 0 && x + w <= width + 1));
      };
      await page.goto(base.href);
      await page.fill("#nick", "Host");
      await check("main .primary");
      const url = new URL("?room=" + id, base).href;
      await page.goto(url);
      await check(".lobby .primary");
      await page.click(".lobby .primary");
      await page.locator(".board").waitFor();
      // Use a predictable penultimate discard, then let the real engine pass the turn.
      room.pile = [0];
      host.hand = [1, 2];
      room.rev++;
      await page.reload();
      await page.locator('[data-card="1"]').click();
      await check(".actions .primary", ".actions button");
      await page.click(".actions .primary");
      const call = page.locator(".actions .call-alert");
      await call.waitFor();
      assert.equal(room.turn, 1);
      assert.equal(room.callSeat, 0);
      assert.ok(await call.isEnabled());
      await call.click();
      await page.locator(".call-alert").waitFor({ state: "detached" });
      assert.equal(room.callSeat, null);
      assert.equal(host.hand.length, 1);
      assert.equal(room.turn, 1);
      room.phase = "win";
      room.turn = 2;
      room.rev++;
      await page.reload();
      await check(".actions .primary", ".actions button");
      await check(".actions button:first-child", ".actions button");
      const [home, rematch] = await page
        .locator(".actions button")
        .evaluateAll((nodes) =>
          nodes.map((node) => {
            const { left, right, top } = node.getBoundingClientRect();
            return {
              left,
              right,
              top,
              overflow: node.scrollWidth - node.clientWidth,
            };
          }),
        );
      assert.ok(Math.abs(home.top - rematch.top) <= 1);
      assert.ok(Math.abs(home.left + rematch.right - width) <= 2);
      assert.ok(rematch.left > home.right && rematch.left - home.right <= 16);
      assert.ok(home.overflow <= 1 && rematch.overflow <= 1);
      await page.click(".actions .primary");
      await page.locator(".board").waitFor();
      await page.close();
      console.log(
        "Late declaration after handoff and rematch passed",
        width,
        language,
      );
    }
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
}
run();

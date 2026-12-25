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
        if ([11, 144].includes(body.ids[0])) {
          state.drawnCard = null;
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

    Object.assign(state, {
      hand: [1, 2, 144],
      drawnCard: 144,
      choosingColor: false,
      rev: state.rev + 1,
    });
    await page.reload();
    await page.locator(".back").waitFor();
    assert.equal(await page.locator(".hand button:enabled").count(), 1);
    assert.equal(
      await page.locator("[data-card='144']").getAttribute("aria-pressed"),
      "true",
    );
    assert.match(await page.locator(".back small").innerText(), /Пас|Pass/i);
    await tap(page.locator(".actions .primary"));
    await picker.waitFor();
    assert.deepEqual(moves.at(-1), [144]);

    // A tap on the only playable card must not undo automatic selection.
    Object.assign(state, {
      top: 36,
      activeColor: 3,
      hand: [1, 2, 38],
      drawnCard: 38,
      choosingColor: false,
      rev: state.rev + 1,
    });
    await page.reload();
    const mint = page.locator("[data-card='38']");
    await tap(mint);
    assert.equal(await mint.getAttribute("aria-pressed"), "true");
    const played = page.waitForRequest(
      (r) => r.url().endsWith("/api") && r.postDataJSON().action === "move",
    );
    await tap(page.locator(".actions .primary"));
    assert.deepEqual((await played).postDataJSON().ids, [38]);

    Object.assign(state, {
      hand: [1, 2, 11],
      drawnCard: 11,
      choosingColor: false,
      rev: state.rev + 1,
      deadline: 31000,
      serverNow: 1000,
      left: 30,
    });
    await page.reload();
    const clock = page.locator(".turn-title span").last();
    for (const second of [30, 29, 28, 27]) {
      await page.waitForFunction(
        (n) =>
          document
            .querySelector(".turn-title span:last-child")
            ?.textContent.includes(String(n)),
        second,
      );
      assert.ok((await clock.textContent()).includes(String(second)));
    }
    await tap(page.locator(".actions .primary"));
    await picker.waitFor();
    assert.deepEqual(moves.at(-1), [11]);
    await tap(page.locator("[data-color='3']"));
    await picker.waitFor({ state: "detached" });
    assert.equal(colors.at(-1), 3);

    Object.assign(state, {
      turn: 1,
      top: 1,
      rev: state.rev + 1,
      deadline: 6000,
      serverNow: 1000,
      hand: [1, 2],
    });
    state.players[1].bot = true;
    await page.reload();
    await page.locator(".hand").waitFor();
    Object.assign(state, {
      turn: 0,
      top: 28,
      lastPlay: { seat: 1, cards: [4, 16, 28] },
      rev: state.rev + 1,
    });
    await page.waitForFunction(
      () => document.querySelectorAll(".drag-card").length >= 4,
    );
    assert.deepEqual(
      await page
        .locator(".drag-card b")
        .allTextContents()
        .then((labels) => labels.slice(-3)),
      ["5", "5", "5"],
    );

    state.players[1].count += 5;
    state.rev++;
    await page.locator(".deal-progress").waitFor();
    assert.match(
      await page.locator(".deal-progress").getAttribute("aria-label"),
      /Guest.*5/,
    );
    assert.equal(await page.locator(".hand button").count(), 2);
    state.players[0].count += 6;
    state.hand.push(13, 14, 15, 16, 17, 144);
    state.drawnCard = 144;
    state.rev++;
    await page.waitForFunction(
      () => document.querySelectorAll(".hand button").length === 8,
    );
    for (let i = 3; i <= 8; i++) {
      await page.waitForFunction(
        (n) =>
          [...document.querySelectorAll(".hand button")].filter(
            (b) => b.offsetWidth > 0,
          ).length === n,
        i,
      );
    }
    await page.locator(".deal-progress").waitFor({ state: "detached" });
    assert.ok(
      await page
        .locator(".hand")
        .evaluate((el) => el.scrollLeft + el.clientWidth >= el.scrollWidth - 2),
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

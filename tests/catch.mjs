import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const url = process.env.GAME_URL || "http://localhost:3000/";
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw Error("Use a local server");
async function api(body) {
  const result = await fetch(new URL("/api", url), {
    method: "POST",
    body: JSON.stringify(body),
  });
  assert.ok(result.ok);
  return result.json();
}
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  for (const catchFirst of [true, false]) {
    const { id, key } = await api({
      action: "create",
      name: "Host",
      avatar: 0,
    });
    const guest = await api({ action: "join", id, name: "Guest", avatar: 1 });
    const keys = [key, guest.key];
    let state = await api({ action: "start", id, key, rev: 0 });
    for (let i = 0; i < 240 && state.callSeat == null; i++) {
      const token = keys[state.turn];
      const view = await api({ id, key: token, action: "poll" });
      const card =
        view.drawnCard ??
        view.hand.find(
          (c) =>
            c >= 144 ||
            c % 12 === 11 ||
            (c % 12 === view.top % 12 && view.top < 144) ||
            Math.floor(c / 12) % 4 === view.activeColor,
        );
      state = await api({
        action: "move",
        id,
        key: token,
        rev: view.rev,
        ids: card === undefined ? [] : [card],
        chosenColor: 0,
      });
    }
    assert.notEqual(state.callSeat, null);
    const target = state.callSeat;
    const catcher = 1 - target;
    const pollSeats = () =>
      Promise.all(keys.map((key) => api({ action: "poll", id, key })));
    const before = await pollSeats();
    assert.equal(before[target].hand.length, 1);
    const pages = await Promise.all(
      keys.map(async (token) => {
        const page = await browser.newPage({
          viewport: { width: 320, height: 568 },
        });
        await page.addInitScript(
          ([id, key]) => localStorage.setItem("wild-deck:" + id, key),
          [id, token],
        );
        await page.goto(new URL("?room=" + id, url).href);
        await page.locator(".call-alert").waitFor({ timeout: 5000 });
        return page;
      }),
    );
    const buttons = pages.map((p) => p.locator(".actions button").first());
    assert.match(await buttons[target].innerText(), /Фініш!/);
    assert.match(await buttons[1 - target].innerText(), /Спіймати!/);
    await buttons[catchFirst ? 1 - target : target].click();
    for (const p of pages)
      await p
        .locator(".call-alert")
        .waitFor({ state: "detached", timeout: 5000 });
    const result = await api({ id, key, action: "poll" });
    assert.equal(result.players[target].count, catchFirst ? 3 : 1);
    assert.equal(result.turn, state.turn);
    assert.equal(result.callSeat, null);
    const after = await pollSeats();
    assert.deepEqual(after[catcher].hand, before[catcher].hand);
    assert.equal(after[target].hand[0], before[target].hand[0]);
    assert.equal(after[target].hand.length, catchFirst ? 3 : 1);
    for (const [seat, page] of pages.entries()) {
      assert.equal(after[seat].deadline, before[seat].deadline);
      assert.equal(after[seat].turn, before[seat].turn);
      assert.equal(after[seat].pending, before[seat].pending);
      assert.deepEqual(
        await page
          .locator(".hand button")
          .evaluateAll((buttons) =>
            buttons.map((button) => Number(button.dataset.card)),
          ),
        after[seat].hand,
      );
      assert.deepEqual(
        (await page.locator(".people b").allTextContents()).map(Number),
        after.map((view) => view.hand.length),
      );
      const note = await page.locator('p[role="status"]').innerText();
      assert.ok(note.includes(before[target].players[target].name));
      assert.match(note, catchFirst ? /\+2/ : /Фініш!/);
    }
    // A stale catch cannot penalize either player a second time.
    await api({ action: "catch", id, key: keys[catcher], rev: state.rev });
    assert.deepEqual(
      (await pollSeats()).map((v) => v.hand),
      after.map((v) => v.hand),
    );
    for (const p of pages) await p.close();
    console.log(catchFirst ? "Catch +2 verified" : "Late last call verified");
  }
} finally {
  await browser.close();
}

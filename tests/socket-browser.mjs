import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const base = new URL(process.env.GAME_URL || "http://localhost:3000");
if (!["localhost", "127.0.0.1"].includes(base.hostname))
  throw Error("Local servers only");

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  const host = await browser.newPage({ locale: "uk-UA" });
  host.setDefaultTimeout(15000);
  const http = [];
  const sent = [];
  const errors = [];
  host.on("pageerror", (error) => errors.push(error.message));
  host.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api")
      http.push(request.postDataJSON().action);
  });
  let blocked = false;
  const initial = Promise.withResolvers();
  const resumed = Promise.withResolvers();
  await host.routeWebSocket("**/live", (client) => {
    if (blocked) return client.close();
    const server = client.connectToServer();
    client.onMessage((frame) => {
      sent.push(JSON.parse(frame).action);
      server.send(frame);
    });
    server.onMessage(async (frame) => {
      const state = JSON.parse(frame);
      // The bot was added, but lose the reply before the browser can see it.
      if (state.reply && sent.at(-1) === "bot") {
        blocked = true;
        await Promise.all([server.close(), client.close()]);
        return;
      }
      client.send(frame);
      if (!state.reply && state.phase === "lobby") {
        if (state.players.length === 1) initial.resolve(state);
        else resumed.resolve(state);
      }
    });
  });
  const snapshot = (event) =>
    Promise.race([
      event.promise,
      delay(15000, null, { ref: false }).then(() => {
        throw Error("Missing WebSocket subscription snapshot");
      }),
    ]);
  await host.goto(base.href);
  await host.fill("#nick", "Host");
  await host.click(".primary");
  const seat = await snapshot(initial);
  await delay(4500); // Longer than the lobby polling interval.
  assert.deepEqual(http, ["create"]);
  assert.deepEqual(sent, ["subscribe"]);

  await host.getByText("Додати бота").click();
  await host.locator(".people div").nth(1).waitFor();
  assert.ok(blocked && http.includes("poll"), "Expected HTTP fallback");
  assert.ok(http.slice(1).every((action) => action === "poll"));
  blocked = false;
  const restored = await snapshot(resumed);
  assert.equal(restored.id, seat.id);
  assert.ok(restored.key === seat.key, "Seat changed on reconnect");
  assert.equal(restored.players.length, 2, "Bot request was replayed");
  const count = http.length;
  await host.click(".primary");
  await host.locator(".back").click();
  await host.locator(".hand button").nth(7).waitFor();
  await delay(2000); // Longer than the in-game polling interval.
  assert.equal(http.length, count, "HTTP still active after reconnect");
  assert.deepEqual(sent, ["subscribe", "bot", "subscribe", "start", "move"]);
  assert.deepEqual(errors, []);
  // Exercise repeated restore throttling without consuming other tests' quotas.
  const restore = await browser.newPage({ locale: "uk-UA" });
  restore.setDefaultTimeout(8000);
  await restore.addInitScript(
    ({ id, key }) => localStorage.setItem("wild-deck:" + id, key),
    seat,
  );
  const attempts = [];
  await restore.route("**/api", (route) => {
    attempts.push(Date.now());
    if (attempts.length > 2)
      return route.fulfill({ json: { ...seat, live: false } });
    return route.fulfill({
      status: 429,
      headers: { "Retry-After": "1" },
      json: {
        error: "Забагато запитів. Спробуй трохи пізніше.",
        retryAfter: 1,
      },
    });
  });
  await restore.goto(host.url());
  await restore.getByText(/Забагато запитів/).waitFor();
  await restore.getByText("EN", { exact: true }).click();
  await restore.getByText(/Too many requests/).waitFor();
  await restore.locator(".lobby").waitFor();
  await restore.locator(".error").waitFor({ state: "hidden" });
  assert.equal(attempts.length, 3);
  assert.ok(attempts.slice(1).every((at, i) => at - attempts[i] >= 950));
  console.log(
    "Browser passed: WebSocket actions, lost reply, HTTP fallback resubscription and bilingual throttling",
  );
} finally {
  await browser.close();
}

import { chromium } from "playwright-core";
import { setTimeout as wait } from "node:timers/promises";
const url = process.env.GAME_URL || "http://localhost:3000/";
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname))
  throw Error("Run the demo on a local server.");
const channel = process.env.BROWSER_CHANNEL || "chrome";
const probe = await chromium.launch({ channel, headless: false });
const screenSize = await (
  await probe.newPage({ viewport: null })
).evaluate(() => [screen.availWidth, screen.availHeight]);
await probe.close();
const width = Math.floor(screenSize[0] / 2);
const windows = [];
let manual = false;
async function open(seat) {
  const browser = await chromium.launch({
    channel,
    headless: false,
    args: [
      `--window-position=${seat * width},0`,
      `--window-size=${width},${screenSize[1]}`,
    ],
  });
  windows.push(browser);
  const page = await browser.newPage({
    viewport: null,
    locale: "uk-UA",
    colorScheme: seat ? "light" : "dark",
  });
  page.setDefaultTimeout(4000);
  return page;
}
async function play(p) {
  const card = p.locator(".hand button:enabled").first();
  if (!(await card.count())) {
    await p.click(".back");
    return;
  }
  await card.scrollIntoViewIfNeeded();
  const a = await card.boundingBox(),
    b = await p.locator(".table > .card").boundingBox();
  if (!a || !b) return;
  const x = a.x + a.width / 2,
    y = a.y + a.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  try {
    for (let i = 1; i <= 24; i++) {
      const t = i / 24;
      await p.mouse.move(
        x + (b.x + b.width / 2 - x) * t,
        y + (b.y + b.height / 2 - y) * t - Math.sin(t * Math.PI) * 22,
      );
      await wait(14);
    }
  } finally {
    await p.mouse.up();
  }
  await wait(450);
  if (await p.locator("[data-color]").count()) {
    await p
      .locator("[data-color]")
      .nth(Math.floor(Math.random() * 4))
      .click();
    await wait(500);
  }
  if (await p.locator(".actions button:first-child:enabled").count())
    await p.locator(".actions button:first-child").click();
  if (await p.locator(".actions .primary:enabled").count())
    await p.click(".actions .primary");
}
try {
  const a = await open(0),
    b = await open(1);
  for (const [i, p] of [a, b].entries()) {
    await p.goto(i ? a.url() : url);
    if (!i) await p.selectOption("#preset", "advanced");
    await p.fill("input", i ? "Міра" : "Лев");
    await p
      .locator(".faces button")
      .nth(i ? 4 : 0)
      .click();
    await p.click(".primary");
    await p.locator(".people").waitFor();
  }
  await a.locator(".people div").nth(1).waitFor();
  for (let i = 2; i < 4; i++) {
    await a.getByText("Додати бота").click();
    await a.locator(".people div").nth(i).waitFor();
  }
  await a.click(".primary");
  await a.locator(".hand").waitFor();
  console.log("Playing", a.url(), screenSize);
  for (const p of [a, b]) {
    await p.exposeFunction("toggleDemo", () => {
      manual = !manual;
      console.log(manual ? "Manual" : "Auto");
    });
    await p.evaluate(() => {
      window.addEventListener("keydown", (event) => {
        if (
          event.code === "KeyP" &&
          !event.repeat &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey
        )
          window.toggleDemo();
      });
    });
  }
  while (!a.isClosed() && !b.isClosed()) {
    await wait(1700);
    if (manual) continue;
    try {
      if (
        (await a.locator("dialog[open]").count()) ||
        (await b.locator("dialog[open]").count())
      )
        continue;
      if (await a.locator("article h1").count()) {
        await wait(4800);
        if (!manual && (await a.locator("article h1").count()))
          await a.click("article .primary");
        continue;
      }
      for (const p of [a, b]) {
        if (await p.locator(".back:enabled").count()) {
          console.log("Turn", await p.locator("article h2").innerText());
          await play(p);
          break;
        }
      }
    } catch (error) {
      console.warn(error.message);
    }
  }
} catch (e) {
  console.error(e);
}
// Keep each demo window available for manual testing until the user closes it.
while (windows.some((w) => w.isConnected())) {
  for (const w of windows)
    if (w.isConnected() && w.contexts().every((c) => c.pages().length === 0))
      await w.close();
  await wait(1000);
}

import test from "node:test";
import assert from "node:assert/strict";
import { Room, player } from "@barva/game";
import { POST } from "./app/api/route";
import { translate } from "./app/messages";
test("eight seats, timeout and privacy", () => {
  const r = new Room();
  for (let i = 0; i < 8; i++) r.add(player(String(i), i));
  assert.throws(() => r.add(player("extra", 1)));
  r.start(0);
  r.tick(30000);
  assert.equal(r.turn, 1);
  assert.equal(r.p[0].hand.length, 7);
  assert.ok(!JSON.stringify(r.view(r.current)).includes(r.p[0].key));
});
test("combo and last call", () => {
  const r = new Room();
  r.add(player("A", 1));
  r.add(player("B", 2));
  r.start(0);
  r.pile = [0];
  r.current.hand = [1, 12, 4];
  assert.throws(() => r.move([1, 12], true, 2));
  r.combo = true;
  r.move([1, 12], true, 3);
  assert.equal(r.top, 12);
  assert.equal(r.p[0].hand.length, 1);
});
test("bots finish with all cards accounted for", () => {
  for (const combo of [true, false]) {
    const r = new Room();
    r.combo = combo;
    for (let i = 0; i < 8; i++) r.add(player(String(i), i, true));
    r.start(0);
    for (let i = 0; i < 3000 && r.phase === "play"; i++) r.tick(r.end);
    assert.equal(r.phase, "win");
    assert.equal(
      new Set([...r.deck, ...r.pile, ...r.p.flatMap((p) => p.hand)]).size,
      132,
    );
  }
});
const api = async (body: object) =>
  (
    await POST(
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    )
  ).json();
test("join, reload, reject duplicate move", async () => {
  const { id, key } = await api({ action: "create", name: "A", avatar: 0 });
  const b = await api({ action: "join", id, name: "B", avatar: 1 });
  const a = await api({ id, key, action: "start", rev: 0 });
  assert.deepEqual((await api({ id, key, action: "poll" })).hand, a.hand);
  const move = { id, key, rev: a.rev, action: "move", ids: [] };
  await api(move);
  assert.equal((await api(move)).hand.length, 7);
  assert.equal((await api({ id, key: b.key, action: "poll" })).turn, 1);
});
test("bot names avoid collisions and only the host can remove a bot before a human seat", async () => {
  const { id, key } = await api({ action: "create", name: "Бот 1", avatar: 0 });
  const added = await api({ action: "bot", id, key });
  assert.equal(added.players[1].name, "Бот 2");
  assert.equal(added.players[1].bot, true);
  const guest = await api({ action: "join", id, name: "Guest", avatar: 2 });
  const denied = await api({ action: "remove", id, key: guest.key });
  assert.equal(denied.players.length, 3);
  const removed = await api({ action: "remove", id, key });
  assert.deepEqual(
    removed.players.map((p: { name: string }) => p.name),
    ["Бот 1", "Guest"],
  );
  assert.equal((await api({ action: "poll", id, key: guest.key })).me, 1);
});
test("English notes preserve player names, card counts and callouts", () => {
  const note = "Бот 2 • Розворот ×3 • Остання!";
  assert.equal(translate(note, false), note);
  assert.equal(translate(note, true), "Bot 2 • Reverse ×3 • Last card!");
  assert.equal(translate("Бот 7", true), "Bot 7");
  assert.equal(
    translate("Оля • час вийшов • добір 1", true),
    "Оля • Time up • Drew 1",
  );
  assert.equal(
    translate("Я • Обмін • Добір +2 • штраф +2", true),
    "Я • Обмін • Draw +2 • Penalty +2",
  );
  assert.equal(
    translate("Аня • запас порожній, хід передано", true),
    "Аня • Empty deck, turn passed",
  );
});
test("room errors and connection failures are localized", async () => {
  const result = await api({ action: "poll", id: "invalid" });
  assert.equal(translate(result.error, true), "Invalid invitation");
  assert.equal(
    translate("Немає зв’язку. Перевір мережу.", true),
    "Connection lost. Check your network.",
  );
  assert.equal(translate("unknown", true), "unknown");
});
test("recycle discards without moving the top, then pass if empty", () => {
  const r = new Room();
  for (let i = 0; i < 8; i++) r.add(player(String(i), i));
  r.start(0);
  r.pile.push(...r.deck.splice(0));
  const top = r.top;
  const n = r.pile.length - 1;
  for (let i = 0; i < n; i++) assert.ok(r.draw(r.p[i % 8]));
  assert.deepEqual(r.pile, [top]);
  assert.equal(new Set([top, ...r.p.flatMap((x) => x.hand)]).size, 132);
  r.move([], false, 1);
  assert.equal(r.turn, 1);
  assert.equal(r.top, top);
});
function table() {
  const r = new Room();
  for (let i = 0; i < 3; i++) r.add(player(String(i), i));
  r.start(0);
  r.pile = [0];
  return r;
}
for (const [card, turn, dir, extra] of [
  [7, 2, -1, 0],
  [8, 2, 1, 0],
  [10, 2, 1, 2],
]) {
  test("special card " + card, () => {
    const r = table();
    r.current.hand = [card, 3, 4];
    r.move([card], false, 1);
    assert.equal(r.turn, turn);
    assert.equal(r.dir, dir);
    assert.equal(r.p[1].hand.length, 6 + extra);
  });
}
test("invalid, duplicate and unowned cards leave state unchanged", () => {
  const r = table();
  r.combo = true;
  r.current.hand = [1, 12, 13];
  const before = JSON.stringify(r);
  for (const ids of [[13], [1, 1], [1, 13], [3]])
    assert.throws(() => r.move(ids, false, 1));
  assert.equal(JSON.stringify(r), before);
});
test("missing last call draws two", () => {
  const r = table();
  r.current.hand = [1, 2];
  r.move([1], false, 1);
  assert.equal(r.p[0].hand.length, 3);
});
test("combo draws through first match", () => {
  const r = table();
  r.combo = true;
  r.deck = [4, 11, 13, 14];
  r.move([], false, 1);
  assert.deepEqual(r.p[0].hand.slice(-3), [14, 13, 11]);
  assert.equal(r.turn, 1);
});
test("winning move ends timer and rematch deals fresh hands", () => {
  const r = table();
  r.current.hand = [10];
  r.move([10], false, 2);
  r.tick(999999);
  assert.equal(r.phase, "win");
  assert.equal(r.turn, 0);
  r.start(1000000);
  assert.deepEqual(
    r.p.map((x) => x.hand.length),
    [6, 6, 6],
  );
  assert.equal(r.phase, "play");
});

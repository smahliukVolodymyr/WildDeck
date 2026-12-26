import test from "node:test";
import assert from "node:assert/strict";
import { Room, player } from "@wild-deck/game";
import { dispatch, type Command } from "./server/game";
import { registerRoom } from "./server/rooms";
import { translate } from "./app/messages";
test("eight seats, timeout and privacy", () => {
  const r = new Room();
  for (let i = 0; i < 8; i++) r.add(player(String(i), i));
  assert.throws(() => r.add(player("extra", 1)));
  r.start(0);
  r.tick(30000);
  assert.equal(r.turn, 1);
  assert.equal(r.p[0].hand.length, 8);
  assert.ok(!JSON.stringify(r.view(r.current)).includes(r.p[0].key));
});
test("combo and last call", () => {
  const r = new Room();
  r.add(player("A", 1));
  r.add(player("B", 2));
  r.start(0);
  r.pile = [0];
  r.current.hand = [1, 13, 4];
  assert.throws(() => r.move([1, 13], true, 2));
  r.combo = true;
  r.move([1, 13], true, 3);
  assert.equal(r.top, 13);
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
      148,
    );
  }
});

function fixture(hands: number[][], top: number, draws: number[], bot = -1) {
  const r = new Room();
  hands.forEach((_, seat) => r.add(player(String(seat), seat, seat === bot)));
  r.start(0);
  r.p.forEach((p, i) => (p.hand = [...hands[i]]));
  r.pile = [top];
  const taken = new Set([top, ...hands.flat(), ...draws]);
  r.deck = Array.from({ length: 148 }, (_, i) => i)
    .filter((c) => !taken.has(c))
    .concat([...draws].reverse());
  return r;
}
function checkDeck(r: Room) {
  const cards = [...r.pile, ...r.deck, ...r.p.flatMap((p) => p.hand)];
  assert.equal(cards.length, 148);
  assert.equal(new Set(cards).size, 148);
}
test("bots and humans always lose their turn after paying a draw penalty, even when the first draw fits", () => {
  for (const bot of [false, true])
    for (const stacking of [false, true, "escalating"] as const)
      for (const drawUntil of [false, true])
        for (const dir of [-1, 1])
          for (const cards of [
            [10],
            [11],
            [10, 22, 34, 46],
            [11, 23, 35, 47],
          ]) {
            const target = dir === 1 ? 1 : 2;
            const r = fixture(
              [
                [...cards, 5, 6],
                [13, 14],
                [15, 16],
              ],
              0,
              [144, 145],
              bot ? target : -1,
            );
            r.dir = dir;
            r.drawUntil = drawUntil;
            r.stacking = stacking;
            r.combo = true;
            const amount = cards.length * (cards[0] === 10 ? 2 : 4);
            r.move(cards, false, 1, false, 3);
            if (stacking) {
              assert.equal(r.turn, target);
              assert.equal(r.pending, amount);
              if (bot) r.tick(r.end);
              else r.move([], false, 2);
            }
            assert.equal(r.turn, 3 - target);
            assert.equal(r.p[target].hand.length, 2 + amount);
            assert.equal(r.p[target].hand[2], 144);
            assert.equal(r.drawnCard, null);
            assert.equal(r.pending, 0);
            checkDeck(r);
          }
});
test("mint matches, color changes and +4 are playable after voluntary draw, but never after timeout", () => {
  for (const bot of [false, true])
    for (const drawUntil of [false, true])
      for (const card of [37, 144, 11]) {
        const r = fixture(
          [
            [1, 2],
            [13, 14],
            [15, 16],
          ],
          36,
          drawUntil ? [25, card] : [card],
          bot ? 0 : -1,
        );
        r.drawUntil = drawUntil;
        if (bot) r.tick(r.end);
        else r.move([], false, r.end - 1);
        assert.equal(r.turn, 0);
        assert.equal(r.drawnCard, card);
        assert.equal(r.view(r.p[1]).drawnCard, null);
        assert.equal(r.current.hand.length, drawUntil ? 4 : 3);
        if (bot) r.tick(r.end);
        else r.move([card], false, r.end - 1, false, 3);
        assert.equal(r.top, card);
        assert.equal(r.turn, card === 11 ? 2 : 1);
        assert.equal(r.p[1].hand.length, card === 11 ? 6 : 2);
        checkDeck(r);
        const expired = fixture(
          [
            [1, 2],
            [13, 14],
          ],
          36,
          [card],
        );
        expired.drawUntil = drawUntil;
        expired.tick(expired.end);
        assert.equal(expired.turn, 1);
        assert.equal(expired.drawnCard, null);
        assert.deepEqual(expired.p[0].hand, [1, 2, card]);
        checkDeck(expired);
      }
});
let hostNumber = 0;
function api(body: Command) {
  if (body.action === "create") hostNumber++;
  const { status, data } = dispatch(body, "192.0.2." + hostNumber, () => {});
  assert.equal(status, 200);
  if ("error" in data) assert.fail(data.error);
  return data;
}
test("join, reload, reject duplicate move", () => {
  const { id, key } = api({ action: "create", name: "A", avatar: 0 });
  const b = api({ action: "join", id, name: "B", avatar: 1 });
  const a = api({ id, key, action: "start", rev: 0 });
  assert.deepEqual(api({ id, key, action: "poll" }).hand, a.hand);
  const move = { id, key, rev: a.rev, action: "move", ids: [] };
  const drawn = api(move);
  const duplicate = api(move);
  assert.equal(duplicate.hand.length, 8);
  assert.equal(duplicate.rev, drawn.rev);
  assert.equal(duplicate.turn, drawn.drawnCard == null ? 1 : 0);
  if (drawn.drawnCard != null) {
    const passed = api({ ...move, rev: drawn.rev });
    assert.equal(passed.hand.length, 8);
  }
  assert.equal(api({ id, key: b.key, action: "poll" }).turn, 1);
});
test("API catch penalizes only the unannounced bot once and preserves the next player's pending +4", () => {
  const now = Date.now();
  const r = fixture(
    [
      [11, 12],
      [1, 2],
      [3, 4],
    ],
    0,
    [144, 145, 146, 147, 5, 6],
    0,
  );
  const id = registerRoom(r, now);
  r.stacking = true;
  r.move([11], false, now, false, 3);
  const { rev, end } = r;
  const request = { id, action: "catch", key: r.p[1].key, rev };
  const caught = api(request);
  assert.deepEqual(caught.hand, [1, 2]);
  assert.equal(caught.callSeat, null);
  assert.equal(caught.turn, 1);
  assert.equal(caught.deadline, end);
  assert.equal(caught.pending, 4);
  assert.equal(caught.players[0].count, 3);
  api(request);
  api({ ...request, key: r.p[2].key });
  assert.deepEqual(r.p[0].hand, [12, 144, 145]);
  const paid = api({ ...request, action: "move", ids: [], rev: r.rev });
  assert.deepEqual(paid.hand, [1, 2, 146, 147, 5, 6]);
  assert.equal(paid.turn, 2);
  checkDeck(r);
});
test("a bot caught after skipping the opponent keeps its separate follow-up turn", () => {
  const r = fixture(
    [
      [8, 1],
      [2, 3],
    ],
    0,
    [4, 5],
    0,
  );
  r.move([8], false, 1);
  const deadline = r.end;
  assert.equal(r.turn, 0);
  assert.ok(r.respondCall(r.p[1], "catch", r.rev));
  assert.equal(r.end, deadline);
  assert.equal(r.turn, 0);
  assert.deepEqual(r.p[0].hand, [1, 4, 5]);
  assert.deepEqual(r.p[1].hand, [2, 3]);
  r.tick(deadline);
  assert.equal(r.top, 1);
  checkDeck(r);
});
test("bot names avoid collisions and only the host can remove a bot before a human seat", () => {
  const { id, key } = api({ action: "create", name: "Бот 1", avatar: 0 });
  const added = api({ action: "bot", id, key });
  assert.equal(added.players[1].name, "Бот 2");
  assert.equal(added.players[1].bot, true);
  const guest = api({ action: "join", id, name: "Guest", avatar: 2 });
  const denied = api({ action: "remove", id, key: guest.key });
  assert.equal(denied.players.length, 3);
  const removed = api({ action: "remove", id, key });
  assert.deepEqual(
    removed.players.map((p: { name: string }) => p.name),
    ["Бот 1", "Guest"],
  );
  assert.equal(api({ action: "poll", id, key: guest.key }).me, 1);
});
test("English notes preserve player names, card counts and callouts", () => {
  const note = "Бот 2 • Розворот ×3 • Фініш!";
  assert.equal(translate(note, false), note);
  assert.equal(translate(note, true), "Bot 2 • Reverse ×3 • Last!");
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
test("room errors and connection failures are localized", () => {
  const { status, data: result } = dispatch(
    { action: "poll", id: "invalid" },
    "192.0.2.1",
    () => {},
  );
  assert.equal(status, 400);
  assert.ok("error" in result);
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
  assert.equal(new Set([top, ...r.p.flatMap((x) => x.hand)]).size, 148);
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
  [11, 2, 1, 4],
]) {
  test("special card " + card, () => {
    const r = table();
    r.current.hand = [card, 3, 4];
    r.move([card], false, 1, false, card === 11 ? 1 : undefined);
    assert.equal(r.turn, turn);
    assert.equal(r.dir, dir);
    assert.equal(r.p[1].hand.length, 7 + extra);
  });
}
test("invalid, duplicate and unowned cards leave state unchanged", () => {
  const r = table();
  r.combo = true;
  r.current.hand = [1, 13, 14];
  const before = JSON.stringify(r);
  for (const ids of [[14], [1, 1], [1, 14], [3]])
    assert.throws(() => r.move(ids, false, 1));
  assert.equal(JSON.stringify(r), before);
});
test("missing a call opens a single catch opportunity", () => {
  const r = table();
  r.current.hand = [1, 2];
  r.move([1], false, 1);
  assert.equal(r.p[0].hand.length, 1);
  assert.equal(r.callSeat, 0);
  const deadline = r.end;
  assert.ok(r.respondCall(r.p[1], "catch", r.rev));
  assert.equal(r.respondCall(r.p[2], "catch", r.rev), false);
  assert.equal(r.respondCall(r.p[0], "declare", r.rev), false);
  assert.equal(r.end, deadline);
  assert.equal(r.turn, 1);
  assert.equal(r.p[0].hand.length, 3);
});
test("draw until match works even with single-card turns", () => {
  const r = table();
  r.drawUntil = true;
  r.deck = [4, 12, 13, 14];
  r.move([], false, 1);
  assert.deepEqual(r.p[0].hand.slice(-3), [14, 13, 12]);
  assert.equal(r.turn, 0);
  r.move([12], false, 2);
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
    [7, 7, 7],
  );
  assert.equal(r.phase, "play");
});

for (const [card, amount] of [
  [10, 2],
  [11, 4],
]) {
  test(
    "stack +" +
      amount +
      " only with its own rank, then collect the full penalty",
    () => {
      const r = table();
      r.stacking = true;
      r.combo = false;
      r.p[0].hand = [card, card + 12, 2];
      r.p[1].hand = [card + 12, 21 - card, 5];
      assert.throws(() => r.move([card, card + 12], false, 1));
      r.move([card], false, 2, false, card === 11 ? 2 : undefined);
      assert.equal(r.pending, amount);
      assert.throws(() => r.move([21 - card], false, 3));
      assert.throws(() => r.move([5], false, 4));
      r.move([card + 12], false, 5, false, card === 11 ? 1 : undefined);
      assert.equal(r.pending, 2 * amount);
      r.move([], false, 6);
      assert.equal(r.pending, 0);
      assert.equal(r.p[2].hand.length, 7 + 2 * amount);
      assert.equal(r.turn, 0);
    },
  );
}
test("timeout pays the pending penalty and advances once", () => {
  const r = table();
  r.stacking = true;
  r.current.hand = [11, 1, 2];
  r.move([11], false, 10, false, 2);
  r.tick(r.end);
  assert.equal(r.p[1].hand.length, 11);
  assert.equal(r.turn, 2);
  assert.equal(r.pending, 0);
});

test("multiple-card turns can still use single draws", () => {
  const r = table();
  r.combo = true;
  r.drawUntil = false;
  r.deck = [4, 12, 13, 14];
  r.move([], false, 1);
  assert.equal(r.p[0].hand.length, 8);
  assert.equal(r.deck.length, 3);
});
test("every combination of room settings survives session restore", () => {
  for (let mask = 0; mask < 8; mask++) {
    const flags = {
      combo: Boolean(mask & 1),
      drawUntil: Boolean(mask & 2),
      stacking: Boolean(mask & 4),
    };
    const { id, key } = api({
      action: "create",
      name: "Host",
      avatar: 0,
      ...flags,
    });
    const { combo, drawUntil, stacking } = api({
      action: "poll",
      id,
      key,
    });
    assert.deepEqual({ combo, drawUntil, stacking }, flags);
  }
});

for (const wild of [11, 144]) {
  test(
    "colorless card " +
      wild +
      " requires a valid color and shares it with all players",
    () => {
      const r = table();
      r.current.hand = [wild, 3, 4];
      for (const invalid of [-1, 4, 1.5]) {
        const before = JSON.stringify(r);
        assert.throws(() => r.move([wild], false, 1, false, invalid));
        assert.equal(JSON.stringify(r), before);
      }
      r.move([wild], false, 1, false, 2);
      for (const p of r.p) assert.equal(r.view(p).activeColor, 2);
      assert.ok(r.fits(25));
      assert.ok(!r.fits(1));
      assert.ok(r.fits(144));
      assert.ok(r.fits(11));
      const restored = Object.assign(new Room(), JSON.parse(JSON.stringify(r)));
      assert.equal(restored.view(restored.current).activeColor, 2);
      restored.current.hand = [25, 3, 4];
      restored.move([25], false, 2);
      assert.ok(restored.fits(13));
    },
  );
}
test("late last call wins the race without changing the next turn", () => {
  const r = table();
  r.p[0].hand = [1, 2];
  r.move([1], false, 1);
  assert.equal(r.respondCall(r.p[1], "declare", r.rev), false);
  assert.equal(r.respondCall(r.p[0], "catch", r.rev), false);
  assert.equal(r.respondCall(r.p[0], "declare", r.rev), true);
  assert.equal(r.respondCall(r.p[1], "catch", r.rev), false);
  assert.equal(r.p[0].hand.length, 1);
  assert.equal(r.turn, 1);
});
test("only the next valid move closes the previous chance, even across a restore", () => {
  const r = table();
  r.p[0].hand = [1, 2];
  r.p[1].hand = [3, 4];
  r.move([1], false, 1);
  const rev = r.rev;
  const restored = Object.assign(new Room(), JSON.parse(JSON.stringify(r)));
  assert.throws(() => restored.move([144], false, 2));
  assert.equal(restored.callSeat, 0);
  restored.move([3], false, 3);
  assert.equal(restored.callSeat, 1);
  assert.equal(restored.respondCall(restored.p[2], "catch", rev), false);
  assert.equal(restored.p[0].hand.length, 1);
  restored.move([], false, 4);
  assert.equal(restored.callSeat, null);
  assert.equal(restored.p[1].hand.length, 1);
});
test("bots allow time to call and then catch an unannounced combo", () => {
  const r = table();
  r.combo = true;
  r.p[0].hand = [1, 13, 2];
  r.p[1].bot = true;
  r.move([1, 13], false, 1);
  r.tick(2000);
  assert.equal(r.callSeat, 0);
  r.tick(4200);
  assert.equal(r.callSeat, null);
  assert.equal(r.p[0].hand.length, 3);
  assert.equal(r.turn, 1);
});
test("predeclared last call never exposes a catch action", () => {
  const r = table();
  r.p[0].hand = [1, 2];
  r.move([1], true, 1);
  assert.equal(r.callSeat, null);
  assert.equal(r.respondCall(r.p[2], "catch", r.rev), false);
});
test("escalating penalties allow an upgrade, never a downgrade", () => {
  const r = table();
  r.stacking = "escalating";
  r.p[0].hand = [10, 2, 3];
  r.p[1].hand = [11, 22, 1];
  r.p[2].hand = [34, 23, 5];
  r.move([10], false, 0);
  assert.ok(r.fits(22));
  assert.ok(r.fits(11));
  r.move([11], false, 1, false, 2);
  assert.equal(r.pending, 6);
  assert.equal(r.activeColor, 2);
  assert.throws(() => r.move([34], false, 2));
  r.move([23], false, 3, false, 1);
  assert.equal(r.pending, 10);
  r.move([], false, 4);
  assert.equal(r.p[0].hand.length, 12);
  assert.equal(r.pending, 0);
});
test("bot upgrades a pending two to a four in escalating mode", () => {
  const r = table();
  r.stacking = "escalating";
  r.p[0].hand = [10, 2, 3];
  r.p[1].hand = [11, 14, 15];
  r.p[1].bot = true;
  r.move([10], false, 0);
  r.tick(r.end);
  assert.equal(r.pending, 6);
  assert.equal(r.activeColor, 1);
});

test("four wild penalties commit once and reject a +2 reply after restore", () => {
  const r = table();
  r.combo = true;
  r.stacking = "escalating";
  r.current.hand = [11, 23, 35, 47, 2, 3];
  r.p[1].hand = [10, 4, 5];
  r.move([11, 23, 35, 47], false, 1);
  const restored = Object.assign(new Room(), JSON.parse(JSON.stringify(r)));
  assert.equal(restored.turn, 0);
  assert.equal(restored.top, 47);
  assert.equal(restored.view(restored.current).colorCount, 4);
  assert.throws(() => restored.move([], false, 2));
  assert.throws(() => restored.chooseColor(4, 2));
  restored.chooseColor(3, 3);
  assert.equal(restored.pending, 16);
  assert.throws(() => restored.chooseColor(2, 4));
  assert.throws(() => restored.move([10], false, 5));
  assert.equal(restored.pending, 16);
  restored.move([], false, 6);
  assert.equal(restored.p[1].hand.length, 19);
});
test("a timed out color choice resolves all four penalties immediately without stacking", () => {
  const r = table();
  r.combo = true;
  r.current.hand = [11, 23, 35, 47, 25, 26];
  r.move([11, 23, 35, 47], false, 1);
  r.tick(r.end);
  assert.equal(r.activeColor, 2);
  assert.equal(r.p[1].hand.length, 23);
  assert.equal(r.turn, 2);
});
for (const [cards, turn, dir] of [
  [[8, 20, 32], 1, 1],
  [[7, 19], 1, 1],
  [[7, 19, 31], 2, -1],
] as const) {
  test("repeat each special effect " + cards, () => {
    const r = table();
    r.combo = true;
    r.current.hand = [...cards, 1, 2];
    r.move([...cards], false, 1);
    assert.equal(r.turn, turn);
    assert.equal(r.dir, dir);
  });
}
test("pairs of +2 add four even in same-rank stacking", () => {
  const r = table();
  r.combo = true;
  r.stacking = true;
  r.current.hand = [10, 22, 1, 2];
  r.move([10, 22], false, 1);
  assert.equal(r.pending, 4);
});

test("four twos allow an upgrade based on the last card", () => {
  const r = table();
  r.combo = true;
  r.stacking = "escalating";
  r.current.hand = [10, 22, 34, 46, 1, 2];
  r.p[1].hand = [11, 5, 6];
  r.move([10, 22, 34, 46], false, 1);
  assert.equal(r.pending, 8);
  r.move([11], false, 2, false, 0);
  assert.equal(r.pending, 12);
  assert.equal(r.fits(10), false);
});

test("a drawn wild is private, survives reload and accepts a color after play", () => {
  const r = table();
  r.combo = true;
  r.current.hand = [13, 14];
  r.deck = [2, 144];
  r.move([], false, 1);
  assert.equal(r.view(r.p[1]).drawnCard, null);
  const restored = Object.assign(new Room(), JSON.parse(JSON.stringify(r)));
  assert.equal(restored.view(restored.current).drawnCard, 144);
  restored.move([144], false, 2);
  assert.ok(restored.view(restored.current).choosingColor);
  restored.chooseColor(3, 3);
  assert.equal(restored.activeColor, 3);
  assert.equal(restored.turn, 1);
  assert.equal(restored.drawnCard, null);
});
test("only the drawn card can be played, even in combo mode", () => {
  const r = table();
  r.combo = true;
  r.current.hand = [1, 2];
  r.deck = [3, 49];
  r.move([], false, 1);
  assert.throws(() => r.move([1], false, 2));
  assert.throws(() => r.move([49, 1], false, 2));
  r.move([], false, 3);
  assert.equal(r.turn, 1);
  assert.deepEqual(r.deck, [3]);
});
test("timing out after drawing does not draw twice", () => {
  const r = table();
  r.deck = [2, 0];
  r.move([], false, 1);
  assert.equal(r.drawnCard, 0);
  r.tick(r.end);
  assert.equal(r.turn, 1);
  assert.deepEqual(r.deck, [2]);
});
test("bots play the matching wild after drawing until a match", () => {
  const r = table();
  r.drawUntil = true;
  r.current.bot = true;
  r.current.hand = [13, 14];
  r.deck = [2, 144, 15];
  r.tick(r.end);
  assert.equal(r.drawnCard, 144);
  r.tick(r.end);
  assert.equal(r.turn, 1);
  assert.equal(r.top, 144);
  assert.equal(r.activeColor, 1);
});

for (const drawUntil of [false, true])
  test(
    "drawn +4 lets the player choose color and applies exactly one penalty, drawUntil=" +
      drawUntil,
    () => {
      const r = table();
      r.drawUntil = drawUntil;
      r.current.hand = [13, 14];
      r.deck = [5, 4, 3, 2, 11, ...(drawUntil ? [15] : [])];
      r.move([], false, 1);
      assert.equal(r.turn, 0);
      assert.equal(r.drawnCard, 11);
      r.move([11], false, 2);
      assert.equal(r.turn, 0);
      assert.ok(r.view(r.current).choosingColor);
      r.chooseColor(2, 3);
      assert.equal(r.activeColor, 2);
      assert.equal(r.turn, 2);
      assert.equal(r.p[1].hand.length, 11);
    },
  );

test("a bot waits five seconds and publishes the entire discard in order", () => {
  const r = table();
  r.combo = true;
  r.p[1].bot = true;
  r.p[0].hand = [1, 2, 3];
  r.p[1].hand = [4, 16, 28, 6, 7];
  r.move([1], false, 100);
  assert.equal(r.end, 5100);
  r.tick(5099);
  assert.equal(r.turn, 1);
  r.tick(5100);
  assert.deepEqual(r.view(r.p[2]).lastPlay, { seat: 1, cards: [4, 16, 28] });
});

test("a rejected action still publishes a turn that expired during dispatch", (t) => {
  const room = new Room();
  const host = player("Host", 0);
  room.add(host);
  room.add(player("Guest", 1));
  const now = Date.now();
  const id = registerRoom(room, now);
  room.start(now);
  const before = room.rev;
  const deadline = room.end;
  t.mock.method(Date, "now", () => deadline);
  const changes: number[] = [];
  const result = dispatch(
    { action: "bot", id, key: host.key },
    "192.0.2.222",
    (code, updated) => {
      assert.equal(code, id);
      changes.push(updated.rev);
    },
  );
  assert.equal(result.status, 400);
  assert.deepEqual(changes, [before + 1]);
  assert.equal(room.turn, 1);
  assert.equal(room.p.length, 2);
});

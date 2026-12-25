import assert from "node:assert/strict";
import test from "node:test";
import { player, Room } from "@wild-deck/game";

// Use deterministic hands and a numbered opener to isolate turn transitions.
function deal(hands: number[][], bots: number[] = []) {
  const room = new Room();
  for (const [seat, hand] of hands.entries()) {
    const p = player(`Seat ${seat}`, seat, bots.includes(seat));
    p.hand = [...hand];
    room.add(p);
  }
  const used = new Set([0, ...hands.flat()]);
  assert.equal(used.size, 1 + hands.flat().length);
  room.deck = Array.from({ length: 148 }, (_, i) => i).filter(
    (c) => !used.has(c),
  );
  room.pile = [0];
  room.phase = "play";
  room.timer(0);
  return room;
}

test("a second reversal restores clockwise order before choosing the next seat", () => {
  const room = deal([
    [7, 1, 2],
    [3, 4],
    [19, 13, 14],
  ]);
  room.move([7], true, 1);
  assert.deepEqual([room.turn, room.dir], [2, -1]);
  room.move([19], true, 2);
  assert.deepEqual([room.turn, room.dir], [0, 1]);
  assert.equal(room.next(), 1);
  assert.equal(room.activeColor, 1);
});

test("a skip with two players gives the same player a fresh turn", () => {
  const room = deal([
    [8, 1, 2],
    [3, 4],
  ]);
  const rev = room.rev;
  room.move([8], true, 2_000);
  assert.equal(room.turn, 0);
  assert.equal(room.rev, rev + 1);
  assert.equal(room.end, 32_000);
  assert.deepEqual(room.p[1].hand, [3, 4]);
  room.move([1], true, 2_100);
  assert.equal(room.turn, 1);
});

test("all eight seats play once per lap in either direction", () => {
  const hands = Array.from({ length: 8 }, (_, seat) => [24 + seat, 36 + seat]);
  hands[0].push(7);
  const room = deal(hands);
  const order = [room.turn];
  for (let t = 1; t <= 8; t++) {
    room.move([], false, t, true);
    order.push(room.turn);
  }
  room.move([7], true, 9);
  order.push(room.turn);
  for (let t = 10; t <= 16; t++) {
    room.move([], false, t, true);
    order.push(room.turn);
  }
  assert.deepEqual(order, [0, 1, 2, 3, 4, 5, 6, 7, 0, 7, 6, 5, 4, 3, 2, 1, 0]);
});

test("draw penalty after reverse targets and skips the previous seat", () => {
  const room = deal([
    [7, 1],
    [2, 3],
    [4, 5],
    [10, 6],
  ]);
  room.move([7], true, 1);
  room.move([10], true, 2);
  assert.equal(room.dir, -1);
  assert.equal(room.turn, 1);
  assert.deepEqual(room.p[2].hand, [4, 5, 147, 146]);
  assert.deepEqual(room.p[0].hand, [1]);
});

test("after reverse, draw-until ends at a match and a timeout still draws only one", () => {
  const room = deal([
    [7, 1],
    [2, 3],
    [4, 5],
    [6, 8],
  ]);
  room.drawUntil = true;
  room.deck = [14, 15, 48, 13, 12];
  room.move([7], true, 1);
  room.move([], false, 2);
  assert.deepEqual(room.p[3].hand, [6, 8, 12, 13, 48]);
  assert.equal(room.turn, 3);
  room.move([], false, 3);
  assert.equal(room.turn, 2);
  room.tick(room.end);
  assert.deepEqual(room.p[2].hand, [4, 5, 15]);
  assert.equal(room.turn, 1);
  assert.equal(room.dir, -1);
});

test("a bot plays matching wilds and chooses its most common remaining color", () => {
  const room = deal(
    [
      [144, 145, 38, 39, 12],
      [2, 3],
    ],
    [0],
  );
  room.combo = true;
  room.tick(room.end);
  assert.equal(room.top, 145);
  assert.equal(room.activeColor, 3);
  assert.deepEqual(room.p[0].hand, [38, 39, 12]);
  assert.equal(room.turn, 1);
  assert.ok(room.fits(37));
  assert.ok(!room.fits(13));
});

test("a bot responds to +4 with +4 only and changes the active color", () => {
  const room = deal(
    [
      [11, 1],
      [144, 10, 23, 24, 25],
      [3, 4],
    ],
    [1],
  );
  room.stacking = true;
  room.move([11], true, 1, false, 3);
  room.tick(room.end);
  assert.equal(room.pending, 8);
  assert.equal(room.activeColor, 2);
  assert.equal(room.turn, 2);
  assert.deepEqual(room.p[1].hand, [144, 10, 24, 25]);
  room.move([], false, room.end - 1);
  assert.equal(room.p[2].hand.length, 10);
  assert.equal(room.pending, 0);
  assert.equal(room.activeColor, 2);
  assert.equal(room.turn, 0);
});

test("a bot with no matching +4 takes the whole stack instead of using its ordinary wild", () => {
  const room = deal(
    [
      [11, 1],
      [23, 2],
      [145, 10, 3],
    ],
    [2],
  );
  room.stacking = true;
  room.move([11], true, 1, false, 0);
  room.move([23], true, 2, false, 1);
  room.tick(room.end);
  assert.equal(room.pending, 0);
  assert.equal(room.turn, 0);
  assert.equal(room.p[2].hand.length, 11);
  assert.ok(room.p[2].hand.includes(145));
  assert.equal(room.top, 23);
});

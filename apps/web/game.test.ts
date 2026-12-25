import test from "node:test";
import assert from "node:assert/strict";
import { Room, player } from "@barva/game";
import { POST } from "./app/api/route";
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
test("join, reload, reject duplicate move", async () => {
  const api = async (body: object) =>
    (
      await POST(
        new Request("http://localhost/api", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      )
    ).json();
  const { id, key } = await api({ action: "create", name: "A", avatar: 0 });
  const b = await api({ action: "join", id, name: "B", avatar: 1 });
  const a = await api({ id, key, action: "start", rev: 0 });
  assert.deepEqual((await api({ id, key, action: "poll" })).hand, a.hand);
  const move = { id, key, rev: a.rev, action: "move", ids: [] };
  await api(move);
  assert.equal((await api(move)).hand.length, 7);
  assert.equal((await api({ id, key: b.key, action: "poll" })).turn, 1);
});

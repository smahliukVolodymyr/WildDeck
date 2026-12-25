import assert from "node:assert/strict";
const url = new URL("/api", process.env.GAME_URL || "http://localhost:3000");
if (!["localhost", "127.0.0.1"].includes(url.hostname))
  throw Error("Local servers only");
let requests = 0;
async function api(body) {
  requests++;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.ok(response.ok, data.error);
  return data;
}
const settings = { combo: true, drawUntil: true, stacking: "escalating" };
const { id, key } = await api({
  action: "create",
  name: "Seat 0",
  avatar: 0,
  ...settings,
});
const keys = [key];
for (let i = 1; i < 8; i++)
  keys.push(
    (await api({ action: "join", name: "Seat " + i, avatar: i, id })).key,
  );
assert.equal(new Set(keys).size, 8);
const poll = () =>
  Promise.all(keys.map((key) => api({ id, key, action: "poll" })));
const rank = (c) => (c >= 144 ? 12 : c % 12);
let rev = 0;
for (let game = 1; game <= 5; game++) {
  let state = await api({ id, key, action: "start", rev });
  assert.equal(state.phase, "play");
  assert.equal(state.pending, 0);
  assert.equal(state.callSeat, null);
  assert.equal(state.turn, 0);
  assert.equal(state.dir, 1);
  assert.ok(state.players.every((p) => p.count === 7));
  let moves = 0;
  while (state.phase === "play" && moves < 2000) {
    const seats = await poll();
    const all = new Set();
    for (const [i, p] of seats.entries()) {
      assert.equal(p.me, i);
      assert.equal(p.rev, state.rev);
      assert.equal(p.turn, state.turn);
      assert.equal(p.hand.length, state.players[i].count);
      for (const [k, v] of Object.entries(settings)) assert.equal(p[k], v);
      for (const c of p.hand) {
        assert.ok(!all.has(c) && c !== p.top);
        all.add(c);
      }
    }
    const p = seats[state.turn],
      r = rank(p.top);
    const c =
      p.drawnCard ??
      p.hand.find((c) =>
        p.pending
          ? rank(c) === r || (r === 10 && rank(c) === 11)
          : rank(c) >= 11 ||
            rank(c) === r ||
            Math.floor(c / 12) % 4 === p.activeColor,
      );
    const ids =
      c === undefined
        ? []
        : p.drawnCard != null
          ? [c]
          : [c, ...p.hand.filter((x) => x !== c && rank(x) === rank(c))];
    state = await api({
      action: "move",
      id,
      key: p.key,
      rev: p.rev,
      ids,
      call: true,
    });
    assert.equal(state.rev, p.rev + 1);
    if (state.choosingColor) {
      assert.equal(state.turn, p.turn);
      assert.equal(state.colorCount, ids.length);
      const choice = {
        action: "color",
        id,
        rev: state.rev,
        chosenColor: moves % 4,
      };
      const outsider = await api({ ...choice, key: keys[(p.turn + 1) % 8] });
      assert.equal(outsider.rev, state.rev);
      state = await api({ ...choice, key: p.key });
      assert.equal(state.rev, p.rev + 2);
      assert.equal(state.activeColor, choice.chosenColor);
    }
    moves++;
  }
  assert.equal(state.phase, "win");
  rev = state.rev;
  for (const p of await poll()) {
    assert.equal(p.turn, state.turn);
    assert.equal(p.phase, "win");
  }
  console.log("Game", game, "moves", moves, "winner", state.turn);
}
console.log("8 seats, 5 games, requests", requests);

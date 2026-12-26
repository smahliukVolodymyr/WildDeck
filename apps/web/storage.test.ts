import { findRoom, pruneRooms, setConnected } from "./server/rooms";
import test from "node:test";
import assert from "node:assert/strict";
import { dispatch, type Command } from "./server/game";

const grace = 5 * 60 * 1000;

let hostNumber = 0;
function request(
  data: Command,
): ReturnType<typeof import("./server/game").snapshot>;
function request(data: Command, expected: number): { error: string };
function request(data: Command, expected = 200) {
  // Simulate separate hosts to exercise room capacity independently of IP quotas.
  if (data.action === "create") hostNumber++;
  const result = dispatch(data, "192.0.2." + hostNumber, () => {});
  assert.equal(result.status, expected);
  return result.data;
}
const create = () => request({ action: "create", name: "Host", avatar: 0 });
const createFull = () =>
  request({ action: "create", name: "Host", avatar: 0 }, 503);

test("at capacity a live seat can still reconnect, but new rooms must wait for expiry", (t) => {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  const { id, key } = create();
  const guest = request({ id, action: "join", name: "Guest", avatar: 1 });
  const game = request({ id, key, action: "start", rev: 0 });
  for (let i = 1; i < 50; i++) create();
  const full = createFull();
  assert.equal(full.error, "Усі 50 кімнат зайняті. Спробуй пізніше.");
  const recovered = request({ id, key, action: "poll" });
  assert.deepEqual(recovered.hand, game.hand);
  assert.equal(recovered.me, 0);
  const rejoined = request({ id, key: guest.key, action: "join" });
  assert.equal(rejoined.me, 1);
  assert.equal(rejoined.players.length, 2);
  assert.equal(rejoined.key, guest.key);
  now = grace - 1;
  createFull();
  now = grace;
  const replacement = create();
  assert.notEqual(replacement.id, id);
  const missing = request({ id, key, action: "poll" }, 400);
  assert.equal(missing.error, "Кімната недоступна");
});

test("authenticated polls renew the idle window, invalid keys and expired invitations do not", (t) => {
  let now = 2 * grace;
  t.mock.method(Date, "now", () => now);
  const { id, key } = create();
  now += grace - 1;
  request({ id, key, action: "poll" });
  now += grace - 1;
  request({ id, key: "wrong", action: "poll" }, 400);
  now++;
  const gone = request({ id, key, action: "poll" }, 400);
  assert.equal(gone.error, "Кімната недоступна");
  const stale = request({ id, action: "join", name: "Guest", avatar: 2 }, 400);
  assert.equal(stale.error, gone.error);
});

test("a successful join renews the room for all seats", (t) => {
  let now = 5 * grace;
  t.mock.method(Date, "now", () => now);
  const { id, key } = create();
  now += grace - 1;
  request({ id, action: "join", name: "Guest", avatar: 2 });
  now += grace - 1;
  const active = request({ id, key, action: "poll" });
  assert.equal(active.players.length, 2);
});

test("only live humans protect rooms from cleanup and reconnect resets the grace period", (t) => {
  let now = 10 * grace;
  t.mock.method(Date, "now", () => now);
  const { id, key } = create();
  request({ id, key, action: "bot" });
  setConnected(id, true, now);
  now += 2 * grace;
  assert.equal(pruneRooms(now), 0);
  assert.ok(findRoom(id, now));
  setConnected(id, false, now);
  now += grace - 1;
  assert.equal(pruneRooms(now), 0);
  setConnected(id, true, now);
  now += grace;
  assert.ok(findRoom(id, now));
  setConnected(id, false, now);
  assert.equal(pruneRooms(now + grace - 1), 0);
  assert.equal(pruneRooms(now + grace), 1);
  assert.equal(findRoom(id, now + grace), undefined);
});

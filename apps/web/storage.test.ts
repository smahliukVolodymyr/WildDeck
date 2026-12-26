import test from "node:test";
import assert from "node:assert/strict";
import { dispatch, type Command } from "./server/game";

const hour = 60 * 60 * 1000;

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
  for (let i = 1; i < 100; i++) create();
  const full = createFull();
  assert.equal(full.error, "Усі 100 кімнат зайняті. Спробуй пізніше.");
  const recovered = request({ id, key, action: "poll" });
  assert.deepEqual(recovered.hand, game.hand);
  assert.equal(recovered.me, 0);
  const rejoined = request({ id, key: guest.key, action: "join" });
  assert.equal(rejoined.me, 1);
  assert.equal(rejoined.players.length, 2);
  assert.equal(rejoined.key, guest.key);
  now = hour - 1;
  createFull();
  now = hour;
  const replacement = create();
  assert.notEqual(replacement.id, id);
  const missing = request({ id, key, action: "poll" }, 400);
  assert.equal(missing.error, "Кімната недоступна");
});

test("authenticated polls renew the idle window, invalid keys and expired invitations do not", (t) => {
  let now = 2 * hour;
  t.mock.method(Date, "now", () => now);
  const { id, key } = create();
  now += hour - 1;
  request({ id, key, action: "poll" });
  now += hour - 1;
  request({ id, key: "wrong", action: "poll" }, 400);
  now++;
  const gone = request({ id, key, action: "poll" }, 400);
  assert.equal(gone.error, "Кімната недоступна");
  const stale = request({ id, action: "join", name: "Guest", avatar: 2 }, 400);
  assert.equal(stale.error, gone.error);
});

test("a successful join renews the room for all seats", (t) => {
  let now = 5 * hour;
  t.mock.method(Date, "now", () => now);
  const { id, key } = create();
  now += hour - 1;
  request({ id, action: "join", name: "Guest", avatar: 2 });
  now += hour - 1;
  const active = request({ id, key, action: "poll" });
  assert.equal(active.players.length, 2);
});

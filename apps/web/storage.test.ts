import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "./app/api/route";

const hour = 60 * 60 * 1000;

async function request(data: object, expected = 200) {
  const result = await POST(
    new Request("http://localhost/api", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  );
  const json = await result.json();
  assert.equal(result.status, expected, json.error);
  return json;
}

const create = (status = 200) =>
  request({ action: "create", name: "Host", avatar: 0 }, status);

test("at capacity a live seat can still reconnect, but new rooms must wait for expiry", async (t) => {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  const { id, key } = await create();
  const guest = await request({ id, action: "join", name: "Guest", avatar: 1 });
  const game = await request({ id, key, action: "start", rev: 0 });
  for (let i = 1; i < 100; i++) await create();
  const full = await create(503);
  assert.equal(full.error, "Усі 100 кімнат зайняті. Спробуй пізніше.");
  const recovered = await request({ id, key, action: "poll" });
  assert.deepEqual(recovered.hand, game.hand);
  assert.equal(recovered.me, 0);
  const rejoined = await request({ id, key: guest.key, action: "join" });
  assert.equal(rejoined.me, 1);
  assert.equal(rejoined.players.length, 2);
  assert.equal(rejoined.key, guest.key);
  now = hour - 1;
  await create(503);
  now = hour;
  const replacement = await create();
  assert.notEqual(replacement.id, id);
  const missing = await request({ id, key, action: "poll" }, 400);
  assert.equal(missing.error, "Кімната недоступна");
});

test("authenticated polls renew the idle window, invalid keys and expired invitations do not", async (t) => {
  let now = 2 * hour;
  t.mock.method(Date, "now", () => now);
  const { id, key } = await create();
  now += hour - 1;
  await request({ id, key, action: "poll" });
  now += hour - 1;
  await request({ id, key: "wrong", action: "poll" }, 400);
  now++;
  const gone = await request({ id, key, action: "poll" }, 400);
  assert.equal(gone.error, "Кімната недоступна");
  const stale = await request(
    { id, action: "join", name: "Guest", avatar: 2 },
    400,
  );
  assert.equal(stale.error, gone.error);
});

test("a successful join renews the room for all seats", async (t) => {
  let now = 5 * hour;
  t.mock.method(Date, "now", () => now);
  const { id, key } = await create();
  now += hour - 1;
  await request({ id, action: "join", name: "Guest", avatar: 2 });
  now += hour - 1;
  const active = await request({ id, key, action: "poll" });
  assert.equal(active.players.length, 2);
});

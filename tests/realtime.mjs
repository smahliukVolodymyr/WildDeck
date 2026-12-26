import assert from "node:assert/strict";
import { on, once } from "node:events";
import WebSocket from "ws";

import { api, base } from "./api.mjs";
const url = new URL("/live", base);
url.protocol = base.protocol === "https:" ? "wss:" : "ws:";
const sockets = new Set();

async function connect(origin = base.origin) {
  const socket = new WebSocket(url, { origin });
  sockets.add(socket);
  await once(socket, "open", { signal: AbortSignal.timeout(5000) });
  return socket;
}

async function subscribe({ id, key, me }) {
  const socket = await connect();
  // Buffer pushes even while the test is awaiting another player's reply.
  const messages = on(socket, "message", { close: ["close"] });
  const send = (body) => socket.send(JSON.stringify(body));
  async function next(timeout = 5000) {
    let timer;
    try {
      const frame = await Promise.race([
        messages.next(),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(Error("Missing WebSocket update")),
            timeout,
          );
        }),
      ]);
      assert.ok(!frame.done, "Unexpected WebSocket close");
      const view = JSON.parse(frame.value[0].toString());
      if (!view.error) {
        assert.equal(view.id, id, "Cross-room update");
        assert.equal(view.me, me, "Wrong recipient");
        assert.ok(view.key === key, "Wrong seat token");
        assert.equal(view.hand.length, view.players[me].count);
        assert.ok(view.players.every((p) => !("hand" in p) && !("key" in p)));
        assert.ok(!("deck" in view) && !("p" in view));
      }
      return view;
    } finally {
      clearTimeout(timer);
    }
  }
  async function state(timeout) {
    const view = await next(timeout);
    assert.ok(!view.error, view.error);
    return view;
  }
  async function act(action, fields = {}) {
    send({ action, ...fields });
    const view = await state();
    assert.equal(view.reply, true, `Expected reply to ${action}`);
    return view;
  }
  send({ action: "subscribe", id, key });
  return { socket, send, next, state, act, initial: await state() };
}

try {
  const foreign = "https://other.invalid";
  await assert.rejects(
    connect(foreign),
    (error) => error.name !== "AbortError",
  );
  const denied = await fetch(new URL("/api", base), {
    method: "POST",
    headers: { Origin: foreign },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ action: "poll" }),
  });
  assert.equal(denied.status, 403);
  for (const [payload, expected] of [
    ["{", 1007],
    [Buffer.from("binary"), 1003],
    ["x".repeat(8193), 1009],
    [JSON.stringify({ action: "move" }), 1008],
  ]) {
    const socket = await connect();
    const rejected = once(socket, "close", {
      signal: AbortSignal.timeout(5000),
    });
    socket.send(payload);
    assert.equal((await rejected)[0], expected);
  }
  const host = await api({ action: "create", name: "Host", avatar: 0 });
  const other = await api({ action: "create", name: "Solo", avatar: 1 });
  const solo = await subscribe(other);
  const a = await subscribe(host);
  const guest = await api({
    action: "join",
    id: host.id,
    name: "Guest",
    avatar: 2,
  });
  assert.equal(
    (await a.state()).players.length,
    2,
    "HTTP join must notify host",
  );
  const b = await subscribe(guest);

  const invalid = await connect();
  const closed = once(invalid, "close", { signal: AbortSignal.timeout(5000) });
  invalid.send(
    JSON.stringify({ action: "subscribe", id: host.id, key: other.key }),
  );
  assert.equal((await closed)[0], 1008);

  const started = await a.act("start", { rev: 0 });
  const received = await b.state();
  assert.ok(!received.reply);
  assert.equal(started.phase, "play");
  assert.equal(received.rev, started.rev);
  assert.equal(received.top, started.top);
  assert.equal(started.hand.length, 7);
  assert.equal(received.hand.length, 7);
  assert.equal(
    new Set([...started.hand, ...received.hand, started.top]).size,
    15,
  );

  // A guest cannot use an action payload to override its bound seat.
  const spoof = await b.act("move", {
    id: host.id,
    key: host.key,
    ids: [],
    rev: started.rev,
  });
  assert.equal(spoof.rev, started.rev);
  assert.deepEqual(spoof.hand, received.hand);
  const drawn = await a.act("move", { ids: [], rev: started.rev });
  const peer = await b.state();
  assert.equal(drawn.hand.length, 8);
  assert.equal(peer.rev, started.rev + 1);
  assert.equal(peer.players[0].count, 8);
  assert.equal(peer.drawnCard, null);
  assert.deepEqual(peer.hand, received.hand);

  const disconnected = once(a.socket, "close", {
    signal: AbortSignal.timeout(5000),
  });
  a.socket.close();
  await disconnected;
  const resumed = (await subscribe(host)).initial;
  assert.deepEqual(resumed.hand, drawn.hand);
  assert.equal(resumed.deadline, drawn.deadline);
  assert.equal(resumed.rev, drawn.rev);
  assert.equal(resumed.drawnCard, drawn.drawnCard);

  // Any leaked updates from the first room would precede this direct reply.
  assert.equal((await solo.act("bot")).players[1].bot, true);
  let game = await solo.act("start", { rev: 0 });
  game = await solo.act("move", { ids: [], rev: game.rev });
  if (game.drawnCard != null)
    game = await solo.act("move", { ids: [], rev: game.rev });
  assert.equal(game.turn, 1);
  const pushed = await solo.state(9000);
  assert.ok(!pushed.reply);
  assert.equal(pushed.rev, game.rev + 1, "Bot must advance without polling");
  assert.ok(pushed.serverNow >= game.deadline);

  const secondTab = await subscribe(guest);
  for (let i = 0; i < 11; i++) b.send({ action: "poll" });
  for (let i = 0; i < 10; i++) assert.equal((await b.state()).reply, true);
  const limited = await b.next();
  assert.ok(limited.error && limited.retryAfter > 0);
  assert.equal(limited.reply, true);
  // HTTP and WebSocket requests consume the same verified seat budget.
  const throttled = await fetch(new URL("/api", base), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ action: "poll", id: host.id, key: guest.key }),
  });
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get("Retry-After"), "1");
  assert.equal((await throttled.json()).retryAfter, 1);

  secondTab.send({ action: "poll" });
  assert.equal((await secondTab.next()).retryAfter, 1);
  // With no sockets left, the first frame on return must include the bot turn.
  const late = await api({ action: "create", name: "Late", avatar: 1 });
  const away = await subscribe(late);
  await away.act("bot");
  let turn = await away.act("start", { rev: 0 });
  turn = await away.act("move", { ids: [], rev: turn.rev });
  if (turn.drawnCard != null)
    turn = await away.act("move", { ids: [], rev: turn.rev });
  assert.equal(turn.turn, 1);
  const left = once(away.socket, "close", {
    signal: AbortSignal.timeout(5000),
  });
  away.socket.close();
  await left;
  await new Promise((resolve) =>
    setTimeout(resolve, turn.deadline - turn.serverNow + 100),
  );
  const back = (await subscribe(late)).initial;
  assert.ok(back.rev > turn.rev);
  assert.ok(back.deadline > back.serverNow);

  const idle = await connect();
  const timeout = once(idle, "close", { signal: AbortSignal.timeout(9000) });
  assert.equal((await timeout)[0], 1008);
  // An authenticated socket survives the subscription deadline.
  // Waiting for a room quota can let a turn expire. Validate queued pushes
  // separately from the direct reply, just as the browser does.
  b.send({ action: "poll" });
  const until = Date.now() + 5000;
  let rev = peer.rev;
  for (;;) {
    const remaining = until - Date.now();
    assert.ok(remaining > 0, "Missing authenticated poll reply");
    const update = await b.state(remaining);
    assert.equal(update.me, guest.me);
    if (update.reply === true) {
      assert.ok(update.rev >= rev);
      break;
    }
    assert.ok(update.rev > rev, "Unexpected update without a new turn");
    rev = update.rev;
  }
  console.log(
    "WebSocket auth, isolation, private pushes, reconnect, bot clock and limits passed",
  );
} finally {
  for (const socket of sockets) socket.terminate();
}

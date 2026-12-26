import assert from "node:assert/strict";
import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import test from "node:test";
import { clientIp, limit } from "./server/limits";

test("only Render's trailing forwarded address overrides the socket peer", () => {
  const previous = process.env.RENDER;
  const req = new IncomingMessage(new Socket());
  Object.defineProperty(req.socket, "remoteAddress", {
    value: "::ffff:192.0.2.1",
  });
  req.headers["x-forwarded-for"] = "198.51.100.2, 203.0.113.3";
  try {
    delete process.env.RENDER;
    assert.equal(clientIp(req), "192.0.2.1");
    process.env.RENDER = "true";
    assert.equal(clientIp(req), "203.0.113.3");
    req.headers["x-forwarded-for"] = "198.51.100.2, invalid";
    assert.equal(clientIp(req), "192.0.2.1");
    req.headers["x-forwarded-for"] = "2001:db8::1";
    assert.equal(clientIp(req), "2001:db8::1");
  } finally {
    if (previous === undefined) delete process.env.RENDER;
    else process.env.RENDER = previous;
  }
});

test("anonymous budgets are isolated per IP and action category", (t) => {
  let now = 0;
  t.mock.method(Date, "now", () => now);
  for (const [action, max] of [
    ["create", 5],
    ["join", 30],
    ["connect", 60],
    ["poll", 120],
  ] as const) {
    for (let i = 0; i < max; i++) assert.equal(limit(action, "one"), 0);
    assert.equal(limit(action, "one"), 60);
    assert.equal(limit(action, "two"), 0);
  }
  assert.equal(limit("unknown", "one"), 60);
  now = 59_999;
  assert.equal(limit("create", "one"), 1);
  now = 60_000;
  assert.equal(limit("create", "one"), 0);
});

test("rolling windows share a seat across connections and separate polling", (t) => {
  let now = 100_000;
  t.mock.method(Date, "now", () => now);
  assert.equal(limit("move", "a", "alice"), 0);
  now += 900;
  for (let i = 0; i < 9; i++) assert.equal(limit("move", "a", "alice"), 0);
  assert.equal(limit("color", "b", "alice"), 1);
  assert.equal(limit("move", "a", "bob"), 0);
  for (let i = 0; i < 10; i++) assert.equal(limit("poll", "a", "alice"), 0);
  assert.equal(limit("poll", "a", "alice"), 1);
  now += 100;
  assert.equal(limit("color", "b", "alice"), 0);
  assert.equal(limit("color", "b", "alice"), 1);
});

test("catch, add bot and start have extra seat-specific limits", (t) => {
  let now = 200_000;
  t.mock.method(Date, "now", () => now);
  for (let i = 0; i < 5; i++) assert.equal(limit("catch", "a", "player"), 0);
  assert.equal(limit("catch", "a", "player"), 1);
  assert.equal(limit("move", "a", "player"), 0);
  for (let i = 0; i < 10; i++) assert.equal(limit("bot", "a", "host"), 0);
  assert.equal(limit("bot", "a", "host"), 60);
  assert.equal(limit("start", "a", "host"), 1);
  now += 1000;
  assert.equal(limit("bot", "a", "host"), 59);
  for (let i = 0; i < 5; i++) assert.equal(limit("start", "a", "host"), 0);
  assert.equal(limit("start", "a", "host"), 60);
  assert.equal(limit("start", "a", "other"), 0);
});

test("identity churn cannot evict existing quotas and expired slots are reused", (t) => {
  let now = 300_000;
  t.mock.method(Date, "now", () => now);
  for (let i = 0; i < 4096; i++) assert.equal(limit("create", String(i)), 0);
  assert.ok(limit("create", "new") > 0);
  for (let i = 1; i < 5; i++) assert.equal(limit("create", "0"), 0);
  assert.equal(limit("create", "0"), 60);
  now += 60_000;
  assert.equal(limit("create", "new"), 0);
});

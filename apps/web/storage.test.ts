import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BlobsServer } from "@netlify/blobs/server";
import { setEnvironmentContext } from "@netlify/blobs";
import { POST } from "./app/api/route";

test("Netlify Blobs restores a live room across requests and rejects stale moves", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "uno-friends-test-"));
  const server = new BlobsServer({ directory });
  const { port } = await server.start();
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const apiURL = "http://127.0.0.1:" + port;
  setEnvironmentContext({
    apiURL,
    edgeURL: apiURL,
    uncachedEdgeURL: apiURL,
    siteID: "demo",
    token: "local-test",
  });
  process.env.BARVA_STORE = "blobs";
  async function request(data: object) {
    const result = await POST(
      new Request("http://localhost/api", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    );
    const json = await result.json();
    assert.equal(result.status, 200, json.error);
    return json;
  }
  const { id, key } = await request({
    action: "create",
    name: "Host",
    avatar: 0,
    stacking: true,
  });
  const guest = await request({ id, action: "join", name: "Guest", avatar: 1 });
  const first = await request({ id, key, action: "start", rev: 0 });
  assert.equal(first.hand.length, 7);
  const draw = { id, key, rev: first.rev, action: "move", ids: [] };
  const after = await request(draw);
  assert.equal(after.hand.length, 8);
  assert.deepEqual((await request(draw)).hand, after.hand);
  const restored = await request({ id, key: guest.key, action: "poll" });
  assert.equal(restored.players[0].count, 8);
  assert.equal(restored.turn, 1);
  assert.equal(restored.stacking, true);
});

import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

export const base = new URL(process.env.GAME_URL || "http://localhost:3000");
if (!["localhost", "127.0.0.1"].includes(base.hostname))
  throw Error("Local servers only");
export let requests = 0;

// Retry only explicit rejections. A transport failure could hide a committed move.
export async function api(body) {
  for (let attempt = 0; ; attempt++) {
    requests++;
    const result = await fetch(new URL("/api", base), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify(body),
    });
    const data = await result.json();
    if (result.status !== 429 || attempt >= 2) {
      assert.ok(result.ok, data.error);
      return data;
    }
    assert.equal(result.headers.get("Retry-After"), String(data.retryAfter));
    assert.ok(
      Number.isInteger(data.retryAfter) &&
        data.retryAfter >= 1 &&
        data.retryAfter <= 60,
    );
    await wait(data.retryAfter * 1000);
  }
}

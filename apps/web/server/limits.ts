import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";

/** Trust the final proxy hop only on Render. Local requests use the TCP peer. */
export function clientIp(req: IncomingMessage): string {
  let ip = req.socket.remoteAddress ?? "unknown";
  if (process.env.RENDER === "true") {
    const header = req.headers["x-forwarded-for"];
    const chain = Array.isArray(header) ? header.at(-1) : header;
    const last = chain?.split(",").at(-1)?.trim();
    if (last && isIP(last) && !last.includes("%")) ip = last;
  }
  if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) return ip.slice(7);
  return ip;
}

const second = 1000;
const minute = 60 * second;
const maxIdentities = 4096;

// Each policy maintains a bounded set of rolling windows. Entries are ordered
// by last acceptance, so clearing stale identities visits only the expired prefix.
function quota(max: number, duration: number) {
  const buckets = new Map<string, number[]>();
  return (identity: string, now: number, consume = true): number => {
    const cutoff = now - duration;
    for (const [key, times] of buckets) {
      if (times[times.length - 1] > cutoff) break;
      buckets.delete(key);
    }

    const times = buckets.get(identity) ?? [];
    // Keep existing players' quotas intact under high identity churn.
    if (!times.length && buckets.size >= maxIdentities) return 1;
    while (times.length && times[0] <= cutoff) times.shift();
    if (times.length >= max) return Math.ceil((times[0] - cutoff) / second);
    if (!consume) return 0;
    times.push(now);
    buckets.delete(identity);
    buckets.set(identity, times);
    return 0;
  };
}

const createRoom = quota(5, minute);
const joinRoom = quota(30, minute);
const connect = quota(60, minute);
const anonymous = quota(120, minute);
const poll = quota(10, second);
const actions = quota(10, second);
const catchCall = quota(5, second);
const addBot = quota(10, minute);
const start = quota(5, minute);

/** Return retry seconds, or zero if accepted. Supply only a verified seat. */
export function limit(action: string, ip: string, seat?: string): number {
  const now = Date.now();
  if (action === "create") return createRoom(ip, now);
  if (action === "join") return joinRoom(ip, now);
  if (action === "connect") return connect(ip, now);
  if (!seat) return anonymous(ip, now);
  if (action === "poll") return poll(seat, now);

  const wait = actions(seat, now);
  // A blocked action must not consume the more specific quota.
  const specific =
    action === "catch"
      ? catchCall
      : action === "bot"
        ? addBot
        : action === "start"
          ? start
          : undefined;
  return Math.max(wait, specific?.(seat, now, !wait) ?? 0);
}

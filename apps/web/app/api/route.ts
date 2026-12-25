import { Room, player } from "@barva/game";
import { randomBytes } from "node:crypto";
const g = globalThis as typeof globalThis & { rooms?: Map<string, Room> };
const rooms = (g.rooms ??= new Map<string, Room>());
export async function POST(req: Request) {
  try {
    const { action, key, id, name, avatar, rev, ids, call, combo } =
      await req.json();
    const now = Date.now();
    if (action === "create") {
      for (const [k, r] of rooms) if (now - r.seen > 86400000) rooms.delete(k);
      const code = randomBytes(6).toString("hex"),
        r = new Room(),
        p = player(name, avatar);
      r.combo = !!combo;
      r.add(p);
      rooms.set(code, r);
      return Response.json({ id: code, key: p.key, ...r.view(p) });
    }
    const r = rooms.get(id);
    if (!r) throw Error("Кімната недоступна");
    r.tick(now);
    let p = r.p.find((x) => x.key === key);
    if (!p && action === "join") {
      p = player(name, avatar);
      r.add(p);
    }
    if (!p) throw Error("Увійди в кімнату");
    r.seen = now;
    if (p === r.p[0]) {
      if (action === "bot") {
        const i = r.p.length;
        r.add(player("Бот " + i, i % 8, true));
      }
      if (action === "remove" && r.phase === "lobby" && r.p.at(-1)?.bot)
        r.p.pop();
      if (action === "start" && rev === r.rev) r.start(now);
    }
    if (
      action === "move" &&
      r.phase === "play" &&
      p === r.current &&
      rev === r.rev
    )
      r.move(ids, call === true, now);
    return Response.json({ id, key: p.key, ...r.view(p) });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Помилка" },
      { status: 400 },
    );
  }
}

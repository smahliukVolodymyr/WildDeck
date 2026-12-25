import { GameError, Room, player } from "@barva/game";
import { randomBytes } from "node:crypto";
const g = globalThis as typeof globalThis & { rooms?: Map<string, Room> };
const rooms = (g.rooms ??= new Map<string, Room>());
export async function POST(req: Request) {
  try {
    const {
      action,
      key,
      id,
      name,
      avatar,
      rev,
      ids,
      call,
      combo,
      drawUntil,
      stacking,
      chosenColor,
    } = await req.json();
    const now = Date.now();
    const cloud =
      process.env.NETLIFY === "true" ||
      "Netlify" in globalThis ||
      process.env.BARVA_STORE === "blobs";
    const store = cloud
      ? (await import("@netlify/blobs")).getStore({
          name: "barva-rooms",
          consistency: "strong",
        })
      : null;
    if (action === "create") {
      for (const [k, r] of rooms) if (now - r.seen > 86400000) rooms.delete(k);
      const code = randomBytes(6).toString("hex"),
        r = new Room(),
        p = player(name, avatar);
      r.combo = !!combo;
      r.drawUntil = drawUntil === undefined ? r.combo : drawUntil === true;
      r.stacking = stacking === true;
      r.add(p);
      if (store) {
        const result = await store.setJSON(code, r, { onlyIfNew: true });
        if (!result.modified) throw new GameError("Спробуй ще раз");
      } else rooms.set(code, r);
      return Response.json({ id: code, key: p.key, ...r.view(p) });
    }
    if (typeof id !== "string" || !/^[a-f0-9]{12}$/.test(id))
      throw new GameError("Некоректне запрошення");
    for (let attempt = 0; attempt < 5; attempt++) {
      const snapshot = await store?.getWithMetadata(id, { type: "json" });
      const r: Room | undefined = store
        ? snapshot &&
          Object.assign(
            new Room(),
            { drawUntil: snapshot.data.combo },
            snapshot.data,
          )
        : rooms.get(id);
      if (!r) throw new GameError("Кімната недоступна");
      const before = JSON.stringify(r);
      r.tick(now);
      let p = r.p.find((x) => x.key === key);
      if (!p && action === "join") {
        p = player(name, avatar);
        r.add(p);
      }
      if (!p) throw new GameError("Увійди в кімнату");
      if (!store) r.seen = now;
      if (action === "uno" || action === "catch") r.respondUno(p, action, rev);
      if (p === r.p[0]) {
        if (action === "bot") {
          const i = r.p.length;
          let number = i;
          while (r.p.some((x) => x.name === "Бот " + number)) number++;
          r.add(player("Бот " + number, i % 8, true));
        }
        if (action === "remove" && r.phase === "lobby") {
          const index = r.p.findLastIndex((x) => x.bot);
          if (index >= 0) r.p.splice(index, 1);
        }
        if (action === "start" && rev === r.rev) r.start(now);
      }
      if (
        action === "move" &&
        r.phase === "play" &&
        p === r.current &&
        rev === r.rev
      )
        r.move(ids, call === true, now, false, chosenColor);
      if (store && snapshot && before !== JSON.stringify(r)) {
        r.seen = now;
        const result = await store.setJSON(id, r, {
          onlyIfMatch: snapshot.etag,
        });
        if (!result.modified) continue;
      }
      return Response.json({ id, key: p.key, ...r.view(p) });
    }
    throw new GameError("Кімната зайнята, повтори хід");
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof GameError
            ? e.message
            : "Помилка сервера. Повтори спробу.",
      },
      { status: 400 },
    );
  }
}

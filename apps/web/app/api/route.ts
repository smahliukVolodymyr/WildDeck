import { GameError, Room, player } from "@wild-deck/game";
import { findRoom, registerRoom } from "../../server/rooms";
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
    if (action === "create") {
      const r = new Room();
      const p = player(name, avatar);
      r.combo = !!combo;
      r.drawUntil = drawUntil === undefined ? r.combo : drawUntil === true;
      r.stacking = stacking === "escalating" ? stacking : stacking === true;
      r.add(p);
      const code = registerRoom(r, now);
      if (!code)
        return Response.json(
          { error: "Усі 100 кімнат зайняті. Спробуй пізніше." },
          { status: 503 },
        );
      return Response.json({ id: code, key: p.key, ...r.view(p) });
    }
    if (typeof id !== "string" || !/^[a-f0-9]{12}$/.test(id))
      throw new GameError("Некоректне запрошення");
    const r = findRoom(id, now);
    if (!r) throw new GameError("Кімната недоступна");
    let p = r.p.find((x) => x.key === key);
    if (!p && action === "join") {
      p = player(name, avatar);
      r.add(p);
    }
    if (!p) throw new GameError("Увійди в кімнату");
    r.seen = now;
    r.tick(now);
    if (action === "declare" || action === "catch")
      r.respondCall(p, action, rev);
    if (
      action === "color" &&
      r.phase === "play" &&
      p === r.current &&
      rev === r.rev
    )
      r.chooseColor(chosenColor, now, call === true);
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
    return Response.json({ id, key: p.key, ...r.view(p) });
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

import { GameError, Room, player } from "@wild-deck/game";
import { findRoom, registerRoom } from "./rooms";
import { limit } from "./limits";
export type Command = {
  action: string;
  id?: string;
  key?: string;
  name?: string;
  avatar?: number;
  rev?: number;
  ids?: number[];
  call?: boolean;
  combo?: boolean;
  drawUntil?: boolean;
  stacking?: boolean | "escalating";
  chosenColor?: number;
};
export const roomActions = new Set([
  "poll",
  "move",
  "color",
  "declare",
  "catch",
  "bot",
  "remove",
  "start",
]);
export function revision(room: Room) {
  return [room.rev, room.p.length, room.callSeat].join(":");
}
export function snapshot(id: string, r: Room, p: Room["current"]) {
  return { id, key: p.key, live: true, ...r.view(p) };
}
export function dispatch(
  body: Command,
  ip: string,
  changed: (id: string, r: Room) => void,
) {
  let tracked: Room | undefined;
  let before: string;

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
    } = body ?? {};
    const now = Date.now();

    const existing =
      typeof id === "string" && /^[a-f0-9]{12}$/.test(id)
        ? findRoom(id, now)
        : undefined;
    const seat = existing?.p.find((x) => !x.bot && x.key === key);
    const valid =
      action === "create" || action === "join" || roomActions.has(action);
    const retryAfter = limit(valid ? action : "unknown", ip, seat?.key);
    if (retryAfter)
      return {
        status: 429,
        data: { error: "Забагато запитів. Спробуй трохи пізніше.", retryAfter },
      };
    if (!valid) throw new GameError("Помилка ходу");
    if (action === "create") {
      const r = new Room();
      const p = player(name, avatar);
      r.combo = !!combo;
      r.drawUntil = drawUntil === undefined ? r.combo : drawUntil === true;
      r.stacking = stacking === "escalating" ? stacking : stacking === true;
      r.add(p);
      const code = registerRoom(r, now);
      if (!code)
        return {
          status: 503,
          data: { error: "Усі 50 кімнат зайняті. Спробуй пізніше." },
        };
      return { status: 200, data: snapshot(code, r, p) };
    }
    if (typeof id !== "string" || !/^[a-f0-9]{12}$/.test(id))
      throw new GameError("Некоректне запрошення");
    const r = existing;
    if (!r)
      return {
        status: 400,
        data: { error: "Кімната недоступна", expired: "room" },
      };
    tracked = r;
    before = revision(r);
    let p = seat;
    if (!p && action === "join") {
      p = player(name, avatar);
      r.add(p);
    }
    if (!p)
      return {
        status: 400,
        data: { error: "Увійди в кімнату", expired: "seat" },
      };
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
    return { status: 200, data: snapshot(id, r, p) };
  } catch (e) {
    return {
      status: 400,
      data: {
        error:
          e instanceof GameError
            ? e.message
            : "Помилка сервера. Повтори спробу.",
      },
    };
  } finally {
    if (tracked && before !== revision(tracked)) changed(body.id, tracked);
  }
}

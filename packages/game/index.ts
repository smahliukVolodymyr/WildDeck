import { randomUUID, randomInt } from "node:crypto";
export const faces = ["🦊", "🐼", "🐸", "🐳", "🐯", "🐨", "🐙", "🐥"];
type Player = {
  key: string;
  name: string;
  avatar: number;
  bot: boolean;
  hand: number[];
};
const initialHandSize = 7;
import {
  baseCards,
  colors,
  rank,
  color,
  wild,
  canStack,
  type Stacking,
} from "./cards";
export { rank, color } from "./cards";
function preferredColor(hand: number[]) {
  const counts = Array<number>(colors).fill(0);
  for (const card of hand) if (!wild(card)) counts[color(card)]++;
  return counts.indexOf(Math.max(...counts));
}
const penalty = (r: number) => (r === 10 ? 2 : r === 11 ? 4 : 0);
export function player(name: string, avatar: number, bot = false): Player {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    !Number.isInteger(avatar) ||
    !faces[avatar]
  )
    throw new GameError("Перевір нік та аватар");
  return {
    name: Array.from(name.trim()).slice(0, 18).join(""),
    avatar,
    bot,
    key: randomUUID(),
    hand: [],
  };
}
function shuffle(a: number[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const botTurnMs = 5000;
export class Room {
  lastPlay: { seat: number; cards: number[] } | null = null;
  p: Player[] = [];
  phase = "lobby";
  deck: number[] = [];
  pile: number[] = [];
  turn = 0;
  dir = 1;
  end = 0;
  rev = 0;
  combo = false;
  drawUntil = false;
  stacking: Stacking = false;
  pending = 0;
  drawnCard: number | null = null;
  callSeat: number | null = null;
  private reaction: { seat: number; at: number } | null = null;
  private clearCall() {
    this.callSeat = null;
    this.reaction = null;
  }
  private openCall(player: Player, now: number) {
    this.callSeat = this.p.indexOf(player);
    const bots = this.p.flatMap((p, seat) => (p.bot ? [seat] : []));
    if (bots.length)
      this.reaction = {
        seat: bots[randomInt(bots.length)],
        at: now + randomInt(2500, 4100),
      };
  }
  respondCall(actor: Player, action: "declare" | "catch", revision: number) {
    if (
      this.phase !== "play" ||
      revision !== this.rev ||
      this.callSeat === null ||
      !this.p.includes(actor)
    )
      return false;
    const target = this.p[this.callSeat];
    if (
      (actor === target) !== (action === "declare") ||
      target.hand.length !== 1
    )
      return false;
    this.clearCall();
    if (actor === target) this.note = target.name + " • Фініш!";
    else this.note = target.name + " • штраф +" + this.drawPenalty(target, 2);
    // This resolves a side action, preserving the current turn and deadline.
    return true;
  }
  private wildColor = 0;
  private colorChoice: { count: number; called: boolean } | null = null;
  note = "";
  seen = Date.now();
  get top() {
    return this.pile[this.pile.length - 1];
  }
  get activeColor() {
    return !this.pile.length || wild(this.top)
      ? this.wildColor
      : color(this.top);
  }
  get current() {
    return this.p[this.turn];
  }
  next() {
    return (this.turn + this.dir + this.p.length) % this.p.length;
  }
  fits(c: number) {
    if (this.drawnCard != null) return c === this.drawnCard;
    if (this.pending > 0) return canStack(c, this.top, this.stacking);
    return (
      wild(c) || color(c) === this.activeColor || rank(c) === rank(this.top)
    );
  }

  add(p: Player) {
    if (this.phase != "lobby" || this.p.length >= 8)
      throw new GameError("Кімната заповнена або гра вже триває");
    if (this.p.some((x) => x.name === p.name))
      throw new GameError("Цей нік зайнято");
    this.p.push(p);
  }
  timer(t: number) {
    this.rev++;
    this.end = t + (this.current.bot ? botTurnMs : 30000);
  }
  start(t: number) {
    if (this.p.length < 2 || this.phase === "play")
      throw new GameError("Потрібно хоча б двоє");
    const deck = Array.from({ length: baseCards + 4 }, (_, i) => i);
    // Pick a numbered opener before shuffling the remaining cards.
    const openers = deck.filter((c) => rank(c) < 7);
    this.pile = deck.splice(openers[randomInt(openers.length)], 1);
    this.deck = shuffle(deck);
    this.lastPlay = null;
    this.pending = 0;
    this.drawnCard = null;
    this.clearCall();
    this.wildColor = 0;
    this.colorChoice = null;
    this.p.forEach((x) => (x.hand = this.deck.splice(-initialHandSize)));
    this.turn = 0;
    this.dir = 1;
    this.phase = "play";
    this.note = "Гру розпочато";
    this.timer(t);
  }
  draw(p: Player) {
    if (!this.deck.length && this.pile.length > 1)
      this.deck = shuffle(this.pile.splice(0, this.pile.length - 1));
    if (!this.deck.length) return false;
    p.hand.push(this.deck.pop()!);
    return true;
  }
  private drawPenalty(p: Player, amount: number) {
    let drawn = 0;
    while (drawn < amount && this.draw(p)) drawn++;
    return drawn;
  }
  move(
    ids: number[],
    call: boolean,
    t: number,
    timeout = false,
    chosenColor?: number,
  ) {
    const p = this.current;
    if (this.colorChoice || !Array.isArray(ids))
      throw new GameError("Помилка ходу");
    if (this.drawnCard != null && !ids.length) {
      this.drawnCard = null;
      this.turn = this.next();
      this.timer(t);
      return;
    }
    if (!ids.length) {
      this.clearCall();
      let n = 0;
      const voluntary = !timeout && this.pending === 0;
      if (this.pending > 0) {
        // Paying a stack ends the turn, even on timeout or when drawing until a match.
        n = this.drawPenalty(p, this.pending);
        this.pending = 0;
      } else {
        while (this.draw(p)) {
          n++;
          if (
            timeout ||
            !(this.drawUntil ?? this.combo) ||
            this.fits(p.hand[p.hand.length - 1])
          )
            break;
        }
      }
      this.note =
        p.name +
        (timeout ? " • час вийшов" : "") +
        (n ? " • добір " + n : " • запас порожній, хід передано");
      const last = p.hand.at(-1);
      if (voluntary && n > 0 && last !== undefined && this.fits(last)) {
        this.drawnCard = last;
        this.rev++;
        this.end = p.bot ? t + botTurnMs : Math.max(this.end, t + 5000);
        return;
      }
    } else {
      const r = rank(ids[0]);
      if (
        (ids.length > 1 && (!this.combo || this.drawnCard != null)) ||
        new Set(ids).size !== ids.length ||
        !this.fits(ids[0]) ||
        ids.some((c) => !p.hand.includes(c) || rank(c) !== r)
      )
        throw new GameError("Перевір вибрані карти");
      if (wild(ids[0]) && chosenColor !== undefined) {
        this.validateColor(chosenColor);
        this.wildColor = chosenColor;
      }
      this.drawnCard = null;
      this.clearCall();
      p.hand = p.hand.filter((c) => !ids.includes(c));
      this.pile.push(...ids);
      this.lastPlay = { seat: this.turn, cards: [...ids] };
      this.note =
        p.name +
        " • " +
        [
          "1",
          "2",
          "3",
          "4",
          "5",
          "6",
          "7",
          "Розворот",
          "Пропуск",
          "Обмін",
          "Добір +2",
          "Добір +4",
          "Зміна кольору",
        ][r] +
        (ids.length > 1 ? " ×" + ids.length : "");
      if (!p.hand.length) {
        this.pending = 0;
        this.phase = "win";
        this.rev++;
        return;
      }
      if (wild(ids[0]) && chosenColor === undefined) {
        // The discard is committed. Only its owner can complete the turn.
        this.end = Math.max(this.end, t + 5000);
        this.colorChoice = { count: ids.length, called: call };
        this.rev++;
        return;
      }
      this.finishPlay(r, ids.length, call, t);
      return;
    }
    this.turn = this.next();
    this.timer(t);
  }
  private validateColor(value: number) {
    if (!Number.isInteger(value) || value < 0 || value >= colors)
      throw new GameError("Обери колір");
  }
  chooseColor(value: number, t: number, call = false) {
    if (!this.colorChoice) throw new GameError("Помилка ходу");
    this.validateColor(value);
    const { count, called } = this.colorChoice;
    this.colorChoice = null;
    this.wildColor = value;
    this.finishPlay(rank(this.top), count, called || call, t);
  }
  private finishPlay(r: number, count: number, call: boolean, t: number) {
    const p = this.current;
    if (p.hand.length === 1) {
      if (call) this.note += " • Фініш!";
      else this.openCall(p, t);
    }
    if (r === 7 && count % 2) this.dir *= -1;
    for (let i = 0; r === 9 && i < count; i++) {
      const pass = this.p.map(
        (x) => x.hand.splice(randomInt(x.hand.length), 1)[0],
      );
      this.p.forEach((x, i) =>
        x.hand.push(pass[(i - this.dir + this.p.length) % this.p.length]),
      );
    }
    const amount = penalty(r) * count;
    if (amount && this.stacking) {
      this.pending += amount;
    } else if (r === 8) {
      for (let i = 0; i < count; i++) this.turn = this.next();
    } else if (amount) {
      this.turn = this.next();
      this.drawPenalty(this.current, amount);
    }
    this.turn = this.next();
    this.timer(t);
  }
  tick(now: number) {
    for (let i = 0; i < 300 && this.phase === "play"; i++) {
      if (this.reaction && this.reaction.at <= Math.min(now, this.end)) {
        const { seat } = this.reaction;
        this.respondCall(
          this.p[seat],
          seat === this.callSeat ? "declare" : "catch",
          this.rev,
        );
      }
      if (now < this.end) break;
      if (this.colorChoice) {
        this.chooseColor(preferredColor(this.current.hand), this.end);
        continue;
      }
      const p = this.current,
        c = p.hand.find((x) => this.fits(x));
      const ids =
        !p.bot || c === undefined
          ? []
          : [
              c,
              ...(this.combo && this.drawnCard == null
                ? p.hand.filter((x) => x !== c && rank(x) === rank(c))
                : []),
            ];
      this.move(
        ids,
        !p.bot || randomInt(3) !== 0,
        this.end,
        !p.bot,
        ids.length && wild(ids[0]) ? preferredColor(p.hand) : undefined,
      );
    }
  }
  view(me: Player) {
    const serverNow = Date.now();
    return {
      phase: this.phase,
      combo: this.combo,
      drawUntil: this.drawUntil ?? this.combo,
      stacking: this.stacking,
      pending: this.pending,
      drawnCard: me === this.current ? this.drawnCard : null,
      choosingColor: this.colorChoice !== null,
      colorCount: this.colorChoice?.count ?? 0,
      calledBeforeColor: !!this.colorChoice?.called,
      callSeat: this.callSeat,
      activeColor: this.activeColor,
      top: this.top,
      turn: this.turn,
      dir: this.dir,
      note: this.note,
      rev: this.rev,
      lastPlay: this.lastPlay,
      serverNow,
      deadline: this.end,
      left: Math.max(0, Math.ceil((this.end - serverNow) / 1000)),
      me: this.p.indexOf(me),
      hand: me.hand,
      players: this.p.map(({ name, avatar, bot, hand }) => ({
        name,
        avatar,
        bot,
        count: hand.length,
      })),
    };
  }
}

export class GameError extends Error {}

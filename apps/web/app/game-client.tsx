"use client";
import { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  LoaderCircle,
  House,
  Copy,
  Plus,
  ArrowRight,
  Users,
  ChevronRight,
} from "lucide-react";
import { Card, marks, symbols } from "./components/card";
import {
  RuleSettings,
  RuleSummary,
  settings,
} from "./components/rule-settings";
import { PlayerRoster } from "./components/player-roster";
import { TurnWheel } from "./components/turn-wheel";
import { useTurnClock } from "./components/use-turn-clock";
import { useCardMotion } from "./components/use-card-motion";
import { useHandLayout } from "./components/use-hand-layout";
import { RulesModal } from "./components/rules-modal";
import { Privacy } from "./components/privacy";
import { rank, color, wild, canStack } from "@wild-deck/game/cards";
import { useLive, type State } from "./use-live";
import { ThemeToggle } from "./theme-toggle";
import { Avatar, avatars } from "./avatar";
import { Logo } from "./logo";
import { translate } from "./messages";
import { ui, avatarNames } from "./i18n";

export default function Home() {
  const [english, setEnglish] = useState(false);
  const language = english ? "en" : "uk";
  const t = ui[language];
  useEffect(() => {
    setEnglish(localStorage.getItem("wild-deck-language") === "en");
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t.title;
  }, [language, t]);
  const playerName = (p: State["players"][number]) =>
    p.bot ? translate(p.name, english) : p.name;
  const cardLabel = (c: number) =>
    [
      wild(c) ? "" : t.colors[color(c)],
      t.specials[rank(c) - 7] ?? symbols[rank(c)],
    ]
      .join(" ")
      .trim();
  const [s, set] = useState<State>(),
    [id, room] = useState(""),
    [name, nick] = useState(""),
    [avatar, face] = useState(0),
    [options, setOptions] = useState(settings(false)),
    [error, msg] = useState(""),
    [ids, pick] = useState<number[]>([]),
    [call, say] = useState(false),
    [copied, copy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    busy = useRef(false),
    last = useRef(-1),
    seq = useRef(0);
  const polling = useRef(false);
  const lastTap = useRef<{
    card: number;
    time: number;
    group: number[];
  } | null>(null);
  const left = useTurnClock(s);
  const motion = useCardMotion(s);
  const handRef = useHandLayout(s?.phase === "play" ? s.hand.length : 0);
  useEffect(() => {
    if (s?.drawnCard != null) {
      handRef.current
        ?.querySelector('[data-card="' + s.drawnCard + '"]')
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [s?.drawnCard, handRef]);
  const [retryAt, setRetryAt] = useState(0);
  function accept(data: State, poll: boolean) {
    if (
      !poll ||
      last.current !== data.rev ||
      error === "offline" ||
      retryAt > 0
    )
      msg("");
    // A catch changes the recipient's hand without starting a new turn.
    if (last.current !== data.rev || s?.callSeat !== data.callSeat)
      motion.capture();
    if (last.current !== data.rev) {
      lastTap.current = null;
      pick(data.drawnCard != null ? [data.drawnCard] : []);
      say(data.me === data.turn && !!data.calledBeforeColor);
      last.current = data.rev;
    }

    setRetryAt(0);
    set(data);
  }
  const live = useLive(
    s,
    (data) => {
      if (polling.current && !busy.current) ++seq.current;
      accept(data, true);
    },
    () => busy.current,
  );
  async function send(
    action: string,
    code = id,
    cards = ids,
    chosenColor?: number,
  ) {
    const poll = action === "poll";
    if (
      busy.current ||
      (poll && (polling.current || live.active.current || Date.now() < retryAt))
    )
      return;
    if (poll) polling.current = true;
    if (!poll) busy.current = true;
    if (action === "move" && cards.length === 1) motion.launch(cards[0]);
    const n = ++seq.current;
    try {
      const token = localStorage.getItem("wild-deck:" + code);
      const data = await live.request(
        JSON.stringify({
          action: action === "moveEmpty" ? "move" : action,
          id: code,
          key: token,
          name,
          avatar,
          ...(action === "create" ? options : {}),
          rev: s?.rev,
          ids: action === "moveEmpty" ? [] : cards,
          chosenColor,
          call,
        }),
      );
      if (n !== seq.current) return;
      if (!poll && ("error" in data || data.rev === last.current))
        motion.cancelLaunch();
      if ("error" in data) {
        if (poll && !data.retryAfter) setRetryAt(0);
        if (data.retryAfter && poll)
          setRetryAt(Date.now() + 1000 * data.retryAfter);
        if (data.expired) {
          if (localStorage.getItem("wild-deck:" + code) === token)
            localStorage.removeItem("wild-deck:" + code);
          last.current = -1;
          set(undefined);
          setRetryAt(0);
          if (data.expired === "room") {
            room("");
            history.replaceState({}, "", location.pathname);
          }
        }
        msg(data.error);
        return;
      }
      if (action === "create") history.replaceState({}, "", "?room=" + data.id);
      localStorage.setItem("wild-deck:" + data.id, data.key);
      room(data.id);
      accept(data, poll);
    } catch {
      if (!poll) motion.cancelLaunch();
      if (n === seq.current) {
        setRetryAt(0);
        msg("offline");
      }
    } finally {
      if (poll) polling.current = false;
      else busy.current = false;
    }
  }
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("room") || "";
    room(code);
    if (code && localStorage.getItem("wild-deck:" + code))
      void send("poll", code);
  }, []);
  useEffect(() => {
    if (!id || s || !localStorage.getItem("wild-deck:" + id)) return;
    const restore = () => void send("poll", id);
    window.addEventListener("online", restore);
    const timer =
      retryAt > 0
        ? setTimeout(restore, Math.max(0, retryAt - Date.now()) + 20)
        : error === "offline"
          ? setInterval(restore, 5000)
          : undefined;
    return () => {
      window.removeEventListener("online", restore);
      clearInterval(timer);
    };
  }, [id, s, error, retryAt]);
  useEffect(() => {
    if (!s || live.connected) return;
    const refresh = () => {
      if (!document.hidden) void send("poll");
    };
    const t = setInterval(
      refresh,
      s.phase === "play"
        ? s.callSeat != null
          ? 450
          : 1500
        : s.phase === "win"
          ? 8000
          : 4000,
    );
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [s, id, error, live.connected, retryAt]);
  const mine = s?.turn === s?.me,
    host = s?.me === 0,
    playing = s?.phase === "play",
    choosing = mine && !!s?.choosingColor;
  const openSeat = s?.callSeat;
  const selfCall = openSeat != null && openSeat === s?.me;
  const canDeclare =
    mine &&
    openSeat == null &&
    (choosing
      ? s?.hand.length === 1
      : ids.length > 0 && s?.hand.length === ids.length + 1);
  const catching = !selfCall && !canDeclare && (!mine || openSeat != null);
  return (
    <>
      <header>
        <Logo />
        <ThemeToggle label={t.theme} />
        <button
          className="size-11 shrink-0"
          aria-label={english ? "Українська" : "English"}
          onClick={() => {
            localStorage.setItem("wild-deck-language", english ? "uk" : "en");
            setEnglish(!english);
          }}
        >
          {english ? "UA" : "EN"}
        </button>
        <button
          className="rules"
          aria-label={t.rules}
          onClick={() => dialog.current?.showModal()}
        >
          <BookOpen size={18} />
          <span className="max-sm:hidden">{t.rules}</span>
        </button>
      </header>
      {!s ? (
        <main>
          <section className="intro">
            <div className="fan" aria-hidden="true">
              {[15, 4, 30, 47].map((c) => (
                <Card c={c} key={c} />
              ))}
            </div>
            <h1>
              {t.hero} <strong>{t.highlight}</strong>
            </h1>
            <p className="intro-copy">
              {english
                ? "Play Classic, go Advanced or choose your own mix of rules."
                : "Грай у класику, спробуй розширений режим або налаштуй гру під себе."}
            </p>
            <p>
              <Users size={18} /> {t.players} <span>•</span> {t.company}
            </p>
          </section>
          <section className="box">
            <h2>{id ? t.joinTitle : t.newTitle}</h2>
            <label htmlFor="nick">{t.nick}</label>
            <input
              id="nick"
              maxLength={18}
              placeholder={t.placeholder}
              value={name}
              onChange={(e) => nick(e.target.value)}
            />
            <label>{t.avatar}</label>
            <div className="faces">
              {avatars.map((x, i) => (
                <button
                  key={x}
                  aria-label={english ? avatarNames[i] : x}
                  aria-pressed={avatar === i}
                  className={avatar === i ? "on" : ""}
                  onClick={() => face(i)}
                >
                  <Avatar i={i} />
                </button>
              ))}
            </div>
            {!id && (
              <RuleSettings options={options} setOptions={setOptions} t={t} />
            )}
            <button
              className="primary"
              disabled={!name.trim()}
              onClick={() => send(id ? "join" : "create")}
            >
              {id ? t.join : t.create}
              <ArrowRight />
            </button>
          </section>
        </main>
      ) : (
        <article ref={motion.board} className={playing ? "board" : undefined}>
          <div className="room-meta">
            <RuleSummary state={s} t={t} />
          </div>
          <PlayerRoster
            state={s}
            playerName={playerName}
            you={t.you}
            cardCount={t.cardCount}
          />
          {s.phase === "lobby" ? (
            <section className="box lobby">
              <h2>{t.lobby}</h2>
              <input
                readOnly
                aria-label={t.link}
                onFocus={(e) => e.target.select()}
                value={location.href}
              />
              <button
                className="option"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    copy(true);
                  } catch {
                    msg("copyFailed");
                  }
                }}
              >
                <Copy />
                {copied ? t.copied : t.copy}
              </button>
              {host ? (
                <>
                  {s.players.length < 8 && (
                    <button className="option" onClick={() => send("bot")}>
                      <Plus />
                      {t.addBot}
                    </button>
                  )}
                  {s.players.some((p) => p.bot) && (
                    <button onClick={() => send("remove")}>
                      {t.removeBot}
                    </button>
                  )}
                  <button
                    className="primary"
                    disabled={s.players.length < 2}
                    onClick={() => send("start")}
                  >
                    {t.start}
                    <ChevronRight />
                  </button>
                </>
              ) : (
                <p>{t.waiting}</p>
              )}
            </section>
          ) : playing ? (
            <>
              <h2 className="turn-title">
                <span>
                  {mine ? t.yourTurn : t.turn(playerName(s.players[s.turn]))}
                </span>
                <span>
                  {" "}
                  · {left} {t.seconds}
                </span>
              </h2>
              <div className="table">
                <button
                  className="back"
                  disabled={!mine || s.choosingColor}
                  onClick={() => {
                    pick([]);
                    send("moveEmpty");
                  }}
                >
                  {motion.dealing && !(mine && s.pending) ? (
                    <span
                      className="deal-progress"
                      role="status"
                      aria-label={t.dealing(
                        playerName(s.players[motion.dealing.seat]),
                        motion.dealing.count,
                      )}
                    >
                      <span>{playerName(s.players[motion.dealing.seat])}</span>
                      <strong>
                        <LoaderCircle aria-hidden="true" size={16} />
                        {motion.dealing.count}
                      </strong>
                    </span>
                  ) : s.pending ? (
                    <span className="penalty">+{s.pending}</span>
                  ) : (
                    "✦"
                  )}
                  <small>{s.drawnCard != null ? t.pass : t.draw}</small>
                </button>
                <TurnWheel state={{ ...s, left }} english={english} />
                <Card
                  c={s.top}
                  activeColor={s.choosingColor ? undefined : s.activeColor}
                  key={s.top}
                />
              </div>
              <div hidden className="played-cards">
                {s.lastPlay?.cards.slice(0, -1).map((c) => (
                  <Card c={c} key={c} />
                ))}
              </div>
              <p role="status">
                {s.choosingColor ? (
                  <>
                    {choosing
                      ? t.chooseColor
                      : t.choosing(playerName(s.players[s.turn]))}
                    {s.colorCount > 1 &&
                      ` · ${symbols[rank(s.top)]} × ${s.colorCount}`}
                  </>
                ) : motion.dealing?.caught ? (
                  <>
                    {t.caught(
                      playerName(s.players[motion.dealing.seat]),
                      motion.dealing.count,
                    )}
                    {mine && s.pending > 0 && t.stillPending(s.pending)}
                  </>
                ) : openSeat != null ? (
                  selfCall ? (
                    t.claimCall
                  ) : (
                    t.missedCall(playerName(s.players[openSeat]))
                  )
                ) : s.drawnCard != null ? (
                  t.drawn
                ) : s.pending > 0 && mine ? (
                  t.pending(
                    s.stacking === "escalating" && rank(s.top) === 10
                      ? t.eitherPenalty
                      : symbols[rank(s.top)],
                    s.pending,
                  )
                ) : (
                  translate(s.note, english)
                )}
              </p>
              <div
                className="hand"
                ref={handRef}
                tabIndex={0}
                role="group"
                aria-label={english ? "Your cards" : "Твої карти"}
              >
                {s.hand.map((c) => {
                  const selected = ids.includes(c),
                    ok =
                      s.drawnCard != null
                        ? c === s.drawnCard
                        : ids.length && s.combo
                          ? rank(ids[0]) === rank(c)
                          : s.pending > 0
                            ? canStack(c, s.top, s.stacking)
                            : wild(c) ||
                              rank(c) === rank(s.top) ||
                              color(c) === s.activeColor;
                  const group = selected
                    ? ids
                    : ids.length && s.combo
                      ? [...ids, c]
                      : [c];
                  const submitGroup = (cards = group) => {
                    lastTap.current = null;
                    pick(cards);
                    void send("move", id, cards);
                  };
                  return (
                    <button
                      key={c}
                      data-card={c}
                      onPointerDown={(event) =>
                        motion.begin(event, submitGroup)
                      }
                      aria-label={cardLabel(c)}
                      aria-pressed={selected}
                      disabled={!mine || s.choosingColor || (!ok && !selected)}
                      className={selected ? "selected" : ""}
                      onClick={(event) => {
                        if (event.detail && motion.suppress.current) {
                          motion.suppress.current = false;
                          return;
                        }
                        const now = performance.now();
                        const quick =
                          event.detail > 0 &&
                          !event.ctrlKey &&
                          !event.metaKey &&
                          !event.shiftKey;
                        if (
                          quick &&
                          lastTap.current?.card === c &&
                          now - lastTap.current.time < 360
                        ) {
                          submitGroup(lastTap.current.group);
                          return;
                        }
                        lastTap.current = quick
                          ? { card: c, time: now, group }
                          : null;
                        if (s.drawnCard === c) return;
                        say(false);
                        pick(
                          selected
                            ? ids.slice(0, ids.indexOf(c))
                            : ids.length && s.combo
                              ? [...ids, c]
                              : [c],
                        );
                      }}
                    >
                      <Card c={c} />
                      {selected && s.combo && (
                        <span className="absolute -top-3 -right-1 z-10 size-6 rounded-full bg-action text-print text-sm leading-6">
                          {ids.indexOf(c) + 1}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {choosing && (
                <div
                  role="group"
                  aria-label={t.chooseColor}
                  className="color-picker"
                >
                  {marks.map((mark, i) => (
                    <button
                      key={mark}
                      className={"c" + i}
                      data-color={i}
                      aria-label={t.colors[i]}
                      title={t.colors[i]}
                      onClick={() => void send("color", id, [], i)}
                    >
                      {mark}
                    </button>
                  ))}
                </div>
              )}
              <div className="actions">
                <button
                  className={
                    openSeat != null && !canDeclare
                      ? "call-alert"
                      : call
                        ? "on"
                        : ""
                  }
                  disabled={
                    s.calledBeforeColor || (openSeat == null && !canDeclare)
                  }
                  onClick={() => {
                    if (selfCall) void send("declare");
                    else if (canDeclare) say(!call);
                    else if (openSeat != null) void send("catch");
                  }}
                >
                  {catching ? t.catchCall : t.last} {call ? "✓" : ""}
                </button>
                {!choosing && (
                  <button
                    className="primary"
                    disabled={!mine || !ids.length}
                    onClick={() => send("move")}
                  >
                    {t.play} {ids.length || ""}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <h1 className="winner">🏆 {playerName(s.players[s.turn])}</h1>
              <p>{t.victory}</p>
              <div className="actions">
                <button onClick={() => window.location.assign("/")}>
                  <House size={18} aria-hidden="true" />
                  {t.home}
                </button>
                {host && (
                  <button className="primary" onClick={() => send("start")}>
                    {t.rematch}
                  </button>
                )}
              </div>
            </>
          )}
        </article>
      )}
      {error && (
        <button className="error" onClick={() => msg("")}>
          {error === "offline" || error === "copyFailed"
            ? t[error]
            : translate(error, english)}{" "}
          ×
        </button>
      )}
      <RulesModal dialog={dialog} t={t} />
      {!s && <Privacy english={english} />}
    </>
  );
}

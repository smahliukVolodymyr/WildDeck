"use client";
import { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  Copy,
  Plus,
  Check,
  ArrowRight,
  Layers,
  Users,
  ChevronRight,
} from "lucide-react";
import type { Room } from "@barva/game";
import { ThemeToggle } from "./theme-toggle";
import { Avatar, avatars } from "./avatar";
import { Logo } from "./logo";
import { translate } from "./messages";
import { ui, avatarNames } from "./i18n";
const faces = avatars,
  symbols = ["1", "2", "3", "4", "5", "6", "7", "↺", "⊘", "⇄", "+2"],
  marks = ["●", "✦", "▲", "◆"];
type State = ReturnType<Room["view"]> & { key: string; id: string };
const color = (c: number) => Math.floor(c / 11) % 4;
function Card({ c }: { c: number }) {
  const v = symbols[c % 11];
  return (
    <span className={"card c" + color(c)}>
      <small>{v}</small>
      <b>{v}</b>
      <em>{marks[color(c)]}</em>
    </span>
  );
}
export default function Home() {
  const [english, setEnglish] = useState(false);
  const language = english ? "en" : "uk";
  const t = ui[language];
  useEffect(() => {
    setEnglish(localStorage.getItem("barva-language") === "en");
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t.title;
  }, [language, t]);
  const playerName = (p: State["players"][number]) =>
    p.bot ? translate(p.name, english) : p.name;
  const cardLabel = (c: number) =>
    [t.colors[color(c)], t.specials[(c % 11) - 7] ?? symbols[c % 11]].join(" ");
  const [s, set] = useState<State>(),
    [id, room] = useState(""),
    [name, nick] = useState(""),
    [avatar, face] = useState(0),
    [combo, mode] = useState(false),
    [error, msg] = useState(""),
    [ids, pick] = useState<number[]>([]),
    [call, say] = useState(false),
    [copied, copy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    busy = useRef(false),
    last = useRef(-1),
    seq = useRef(0);
  const polling = useRef(false);
  async function send(action: string, code = id) {
    const poll = action === "poll";
    if (busy.current || (poll && polling.current)) return;
    if (poll) polling.current = true;
    if (!poll) busy.current = true;
    const n = ++seq.current;
    try {
      const data = await (
        await fetch("/api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: action === "moveEmpty" ? "move" : action,
            id: code,
            key: localStorage.getItem("barva:" + code),
            name,
            avatar,
            combo,
            rev: s?.rev,
            ids: action === "moveEmpty" ? [] : ids,
            call,
          }),
          signal: AbortSignal.timeout(7000),
        })
      ).json();
      if (n !== seq.current) return;
      if (data.error) {
        msg(data.error);
        return;
      }
      if (!poll || last.current !== data.rev || error === "offline") msg("");
      if (last.current !== data.rev) {
        pick([]);
        say(false);
        last.current = data.rev;
      }
      if (action === "create") history.replaceState({}, "", "?room=" + data.id);
      localStorage.setItem("barva:" + data.id, data.key);
      room(data.id);
      set(data);
    } catch {
      if (n === seq.current) msg("offline");
    } finally {
      if (poll) polling.current = false;
      else busy.current = false;
    }
  }
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("room") || "";
    room(code);
    if (code && localStorage.getItem("barva:" + code)) void send("poll", code);
  }, []);
  useEffect(() => {
    if (!id || s || !localStorage.getItem("barva:" + id)) return;
    const restore = () => void send("poll", id);
    window.addEventListener("online", restore);
    const timer = error === "offline" ? setInterval(restore, 5000) : undefined;
    return () => {
      window.removeEventListener("online", restore);
      clearInterval(timer);
    };
  }, [id, s, error]);
  useEffect(() => {
    if (!s) return;
    const refresh = () => {
      if (!document.hidden) void send("poll");
    };
    const t = setInterval(
      refresh,
      s.phase === "play" ? 1500 : s.phase === "win" ? 8000 : 4000,
    );
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [s, id, error]);
  const mine = s?.turn === s?.me,
    host = s?.me === 0,
    playing = s?.phase === "play";
  return (
    <>
      <header>
        <Logo />
        <ThemeToggle label={t.theme} />
        <button
          className="size-11 shrink-0"
          aria-label={english ? "Українська" : "English"}
          onClick={() => {
            localStorage.setItem("barva-language", english ? "uk" : "en");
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
              {[14, 4, 28, 34].map((c) => (
                <Card c={c} key={c} />
              ))}
            </div>
            <h1>
              {t.hero}
              <br />
              <strong>{t.highlight}</strong>
            </h1>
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
              {faces.map((x, i) => (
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
              <>
                <label>{t.mode}</label>
                {t.modes.map((x, i) => (
                  <button
                    key={x}
                    aria-pressed={combo === !!i}
                    className={"option " + (combo === !!i ? "on" : "")}
                    onClick={() => mode(!!i)}
                  >
                    <Layers />
                    <div>
                      {x}
                      <small>{t.descriptions[i]}</small>
                    </div>
                    {combo === !!i && <Check />}
                  </button>
                ))}
              </>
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
        <article>
          <p>
            {t.modes[Number(s.combo)]} · {s.players.length}/8{" "}
            {playing && (s.dir === 1 ? "↻" : "↺")}
          </p>
          <div className="people">
            {s.players.map((p, i) => (
              <div key={i} className={playing && s.turn === i ? "on" : ""}>
                <Avatar i={p.avatar} />
                <span title={playerName(p)}>
                  {i === s.me ? t.you : playerName(p)}
                </span>
                {playing && <b>{p.count}</b>}
              </div>
            ))}
          </div>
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
              <h2>
                {mine ? t.yourTurn : t.turn(playerName(s.players[s.turn]))} ·{" "}
                {s.left} {t.seconds}
              </h2>
              <div className="table">
                <button
                  className="back"
                  disabled={!mine}
                  onClick={() => {
                    pick([]);
                    send("moveEmpty");
                  }}
                >
                  ✦<small>{t.draw}</small>
                </button>
                <Card c={s.top} key={s.rev} />
              </div>
              <p>{translate(s.note, english)}</p>
              <div className="hand">
                {s.hand.map((c) => {
                  const selected = ids.includes(c),
                    ok =
                      ids.length && s.combo
                        ? ids[0] % 11 === c % 11
                        : c % 11 === s.top % 11 || color(c) === color(s.top);
                  return (
                    <button
                      key={c}
                      aria-label={cardLabel(c)}
                      aria-pressed={selected}
                      disabled={!mine || (!ok && !selected)}
                      className={selected ? "selected" : ""}
                      onClick={() =>
                        pick(
                          selected
                            ? ids.slice(0, ids.indexOf(c))
                            : s.combo
                              ? [...ids, c]
                              : [c],
                        )
                      }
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
              <div className="actions">
                <button
                  className={call ? "on" : ""}
                  disabled={!mine || s.hand.length - ids.length !== 1}
                  onClick={() => say(!call)}
                >
                  {t.last} {call ? "✓" : ""}
                </button>
                <button
                  className="primary"
                  disabled={!mine || !ids.length}
                  onClick={() => send("move")}
                >
                  {t.play} {ids.length || ""}
                </button>
              </div>
            </>
          ) : (
            <>
              <h1>🏆 {playerName(s.players[s.turn])}</h1>
              <p>{t.victory}</p>
              {host && (
                <button className="primary" onClick={() => send("start")}>
                  {t.rematch}
                </button>
              )}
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
      <dialog ref={dialog}>
        <button
          style={{ float: "right" }}
          aria-label={t.close}
          onClick={() => dialog.current?.close()}
        >
          ✕
        </button>
        <h2>{t.how}</h2>
        {t.instructions.map((rule) => (
          <p key={rule}>{rule}</p>
        ))}
      </dialog>
    </>
  );
}

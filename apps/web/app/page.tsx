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
const faces = Array.from("🦊🐼🐸🐳🐯🐨🐙🐥"),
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
      if (!poll || last.current !== data.rev) msg("");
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
      msg("Немає зв’язку. Перевір мережу.");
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
    if (!s) return;
    const t = setInterval(() => send("poll"), 750);
    return () => clearInterval(t);
  }, [s, id, error]);
  const mine = s?.turn === s?.me,
    host = s?.me === 0,
    playing = s?.phase === "play";
  return (
    <>
      <header>
        <a href="/">
          <i>✦</i>Барва
        </a>
        <button className="rules" onClick={() => dialog.current?.showModal()}>
          <BookOpen size={18} />
          Правила
        </button>
      </header>
      {!s ? (
        <main>
          <section className="intro">
            <div className="fan">
              {[14, 4, 28, 34].map((c) => (
                <Card c={c} key={c} />
              ))}
            </div>
            <h1>
              Злови свою
              <br />
              <strong>барву!</strong>
            </h1>
            <p>
              <Users size={18} /> 2–8 гравців <span>•</span> З друзями або
              ботами
            </p>
          </section>
          <section className="box">
            <h2>{id ? "Вхід у кімнату" : "Нова кімната"}</h2>
            <label htmlFor="nick">Твій нік</label>
            <input
              id="nick"
              maxLength={18}
              placeholder="Введи ім’я"
              value={name}
              onChange={(e) => nick(e.target.value)}
            />
            <label>Аватар</label>
            <div className="faces">
              {faces.map((x, i) => (
                <button
                  key={x}
                  className={avatar === i ? "on" : ""}
                  onClick={() => face(i)}
                >
                  {x}
                </button>
              ))}
            </div>
            {!id && (
              <>
                <label>Режим гри</label>
                {["Класика", "Комбо"].map((x, i) => (
                  <button
                    key={x}
                    className={"option " + (combo === !!i ? "on" : "")}
                    onClick={() => mode(!!i)}
                  >
                    <Layers />
                    <div>
                      {x}
                      <small>
                        {i
                          ? "Однакові значення разом. Добір до збігу."
                          : "Одна карта за хід. Добір по одній."}
                      </small>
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
              {id ? "Приєднатися" : "Створити кімнату"}
              <ArrowRight />
            </button>
          </section>
        </main>
      ) : (
        <article>
          <p>
            {s.combo ? "Комбо" : "Класика"} · {s.players.length}/8{" "}
            {playing && (s.dir === 1 ? "↻" : "↺")}
          </p>
          <div className="people">
            {s.players.map((p, i) => (
              <div key={i} className={playing && s.turn === i ? "on" : ""}>
                {faces[p.avatar]} {p.name}
                {i === s.me ? " (ти)" : ""} {playing && " · " + p.count}
              </div>
            ))}
          </div>
          {s.phase === "lobby" ? (
            <section className="box lobby">
              <h2>Збираємо компанію</h2>
              <input
                readOnly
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
                    msg("Скопіюй посилання з поля вище");
                  }
                }}
              >
                <Copy />
                {copied ? "Скопійовано" : "Копіювати запрошення"}
              </button>
              {host ? (
                <>
                  {s.players.length < 8 && (
                    <button className="option" onClick={() => send("bot")}>
                      <Plus />
                      Додати бота
                    </button>
                  )}
                  {s.players.at(-1)?.bot && (
                    <button onClick={() => send("remove")}>
                      Прибрати бота
                    </button>
                  )}
                  <button
                    className="primary"
                    disabled={s.players.length < 2}
                    onClick={() => send("start")}
                  >
                    Почати гру
                    <ChevronRight />
                  </button>
                </>
              ) : (
                <p>Чекаємо на старт</p>
              )}
            </section>
          ) : playing ? (
            <>
              <h2>
                {mine ? "Твій хід" : "Ходить " + s.players[s.turn].name} ·{" "}
                {s.left} с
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
                  ✦<small>Взяти</small>
                </button>
                <Card c={s.top} key={s.rev} />
              </div>
              <p>{s.note}</p>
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
                  Остання! {call ? "✓" : ""}
                </button>
                <button
                  className="primary"
                  disabled={!mine || !ids.length}
                  onClick={() => send("move")}
                >
                  Зіграти {ids.length || ""}
                </button>
              </div>
            </>
          ) : (
            <>
              <h1>🏆 {s.players[s.turn].name}</h1>
              <p>Перемога!</p>
              {host && (
                <button className="primary" onClick={() => send("start")}>
                  Реванш
                </button>
              )}
            </>
          )}
        </article>
      )}
      {error && (
        <button className="error" onClick={() => msg("")}>
          {error} ×
        </button>
      )}
      <dialog ref={dialog}>
        <button
          style={{ float: "right" }}
          onClick={() => dialog.current?.close()}
        >
          ✕
        </button>
        <h2>Як грати</h2>
        <p>
          У кожного 6 карт. Перемагає той, хто першим скине всі. Зістав колір
          (значок) або значення з верхньою картою. Обери карту й натисни
          «Зіграти».
        </p>
        <p>
          Класика — одна карта за хід. Комбо — можна додати карти того ж
          значення будь-якого кольору. Остання задає колір, ефект діє один раз.
          Повторний клік знімає карту й усі наступні.
        </p>
        <p>
          Замість ходу натисни «Взяти». У класиці береш одну, у комбо — до
          першого збігу або вичерпання запасу. Через 30 с автоматично береш одну
          й передаєш хід.
        </p>
        <p>
          ↺ Зміни напрямок. ⊘ Пропусти наступного. +2 Наступний бере дві та
          пропускає хід. ⇄ Кожен передає випадкову карту наступному.
        </p>
        <p>
          Залишиться одна карта? Перед підтвердженням натисни «Остання!», інакше
          добереш дві. Перемога завершує гру одразу.
        </p>
      </dialog>
    </>
  );
}

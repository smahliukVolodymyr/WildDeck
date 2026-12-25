import type { Room } from "@wild-deck/game";
import { translate } from "../messages";
import "./turn-wheel.css";

type WheelState = Pick<
  ReturnType<Room["view"]>,
  "players" | "turn" | "dir" | "left" | "me" | "callSeat"
>;

export function TurnWheel({
  state,
  english,
}: {
  state: WheelState;
  english: boolean;
}) {
  const { players, turn, dir, left, me } = state;
  const name = (seat: number) => {
    if (seat === me) return english ? "You" : "Ти";
    const player = players[seat];
    return player.bot ? translate(player.name, english) : player.name;
  };
  const current = name(turn);
  const next = name((turn + dir + players.length) % players.length);
  const clockwise = dir === 1;
  const duration = players[turn].bot
    ? state.callSeat != null || left > 2
      ? 5
      : 2
    : 30;
  const progress = Math.min(1, Math.max(0, left / duration));
  const direction = english
    ? clockwise
      ? "Clockwise"
      : "Counterclockwise"
    : clockwise
      ? "За годинниковою стрілкою"
      : "Проти годинникової стрілки";
  const description = english
    ? `${direction}. Now: ${current}. Next: ${next}. ${left} s`
    : `${direction}. Зараз ходить ${current}. Далі — ${next}. ${left} с`;
  return (
    <div
      role="img"
      className="turn-wheel"
      aria-label={description}
      title={description}
      data-reverse={!clockwise}
      data-urgent={duration === 30 && left <= 5}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="48" className="turn-wheel-face" />
        <g transform={clockwise ? undefined : "translate(120 0) scale(-1 1)"}>
          <circle
            key={turn}
            className="turn-wheel-progress"
            cx="60"
            cy="60"
            r="48"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={100 * (1 - progress)}
            transform="rotate(-90 60 60)"
          />
          <g className="turn-wheel-arrows">
            {[0, 120, 240].map((angle) => (
              <path
                key={angle}
                transform={`rotate(${angle} 60 60)`}
                d="M 17.1 24 A 56 56 0 0 1 93 14.75 M 85 15.25 L 93 14.75 L 90.5 7"
              />
            ))}
          </g>
        </g>
      </svg>
      <div className="turn-wheel-content" key={turn} aria-hidden="true">
        <span>{current}</span>
        <b>
          {clockwise ? "↻" : "↺"} {left}
          <small>{english ? "s" : "с"}</small>
        </b>
        <span>→ {next}</span>
      </div>
    </div>
  );
}

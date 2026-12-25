import type { Room } from "@wild-deck/game";
import { Avatar } from "../avatar";
type Roster = Pick<
  ReturnType<Room["view"]>,
  "players" | "turn" | "me" | "phase"
>;
export function PlayerRoster({
  state: s,
  playerName,
  you,
}: {
  state: Roster;
  playerName: (player: Roster["players"][number]) => string;
  you: string;
}) {
  const playing = s.phase === "play";
  return (
    <div className="people">
      {s.players.map((p, i) => (
        <div key={i} className={playing && s.turn === i ? "on" : ""}>
          <Avatar i={p.avatar} />
          <span title={playerName(p)}>{i === s.me ? you : playerName(p)}</span>
          {playing && <b>{p.count}</b>}
        </div>
      ))}
    </div>
  );
}

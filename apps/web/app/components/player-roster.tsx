import { Copy } from "lucide-react";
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
  cardCount,
}: {
  state: Roster;
  playerName: (player: Roster["players"][number]) => string;
  you: string;
  cardCount: (name: string, n: number) => string;
}) {
  const playing = s.phase === "play";
  return (
    <div className="people">
      {s.players.map((p, i) => (
        <div key={i} className={playing && s.turn === i ? "on" : ""}>
          <Avatar i={p.avatar} />
          <span
            onPointerEnter={({ currentTarget: el }) => {
              if (el.scrollWidth > el.clientWidth) el.title = playerName(p);
              else el.removeAttribute("title");
            }}
          >
            {i === s.me ? you : playerName(p)}
          </span>
          {playing && (
            <b
              role="img"
              title={cardCount(playerName(p), p.count)}
              aria-label={cardCount(playerName(p), p.count)}
            >
              <Copy aria-hidden="true" size={14} />
              {p.count}
            </b>
          )}
        </div>
      ))}
    </div>
  );
}

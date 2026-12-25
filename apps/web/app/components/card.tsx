import { rank, color, wild } from "@wild-deck/game/cards";
export const symbols = [
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "↺",
    "⊘",
    "⇄",
    "+2",
    "+4",
    "✥",
  ],
  marks = ["●", "✦", "▲", "◆"];
export function Card({ c, activeColor }: { c: number; activeColor?: number }) {
  const v = symbols[rank(c)];
  const suit = wild(c) ? activeColor : color(c);
  return (
    <span className={"card " + (suit === undefined ? "wild" : "c" + suit)}>
      <small>{v}</small>
      <b>{v}</b>
      <em>{suit === undefined ? "✥" : marks[suit]}</em>
    </span>
  );
}

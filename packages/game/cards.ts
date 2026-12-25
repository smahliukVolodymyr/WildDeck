const ranks = 12;
// Preserve the original off/same-rank values in stored rooms.
export type Stacking = boolean | "escalating";
export const canStack = (card: number, top: number, mode: Stacking) =>
  !!mode &&
  (rank(card) === rank(top) ||
    (mode === "escalating" && rank(top) === 10 && rank(card) === 11));
export const colors = 4;
const copies = 3;
export const baseCards = ranks * colors * copies;
export const rank = (c: number) => (c >= baseCards ? 12 : c % ranks);
export const wild = (c: number) => rank(c) >= 11;
export const color = (c: number) =>
  wild(c) ? -1 : Math.floor(c / ranks) % colors;

const ranks = 12;
export const colors = 4;
const copies = 3;
export const baseCards = ranks * colors * copies;
export const rank = (c: number) => (c >= baseCards ? 12 : c % ranks);
export const wild = (c: number) => rank(c) >= 11;
export const color = (c: number) =>
  wild(c) ? -1 : Math.floor(c / ranks) % colors;

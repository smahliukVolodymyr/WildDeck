import { randomBytes } from "node:crypto";
import type { Room } from "@wild-deck/game";

const capacity = 100;
const idleLimit = 60 * 60 * 1000;

// Share live games across route reloads within this Node.js process.
const runtime = globalThis as typeof globalThis & {
  wildDeckRooms?: Map<string, Room>;
};
const rooms = (runtime.wildDeckRooms ??= new Map<string, Room>());

function expired(room: Room, now: number) {
  return now - room.seen >= idleLimit;
}

export function findRoom(id: string, now: number) {
  const room = rooms.get(id);
  if (room && expired(room, now)) {
    rooms.delete(id);
    return undefined;
  }
  // Only an authenticated player or a successful join refreshes activity.
  return room;
}

export function registerRoom(room: Room, now: number) {
  // Expire idle rooms before checking capacity, without a background timer.
  for (const [id, existing] of rooms) {
    if (expired(existing, now)) rooms.delete(id);
  }
  if (rooms.size >= capacity) return undefined;
  let id: string;
  do {
    id = randomBytes(6).toString("hex");
  } while (rooms.has(id));
  room.seen = now;
  rooms.set(id, room);
  return id;
}

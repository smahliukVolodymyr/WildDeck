import { randomBytes } from "node:crypto";
import type { Room } from "@wild-deck/game";

const capacity = 50;
const idleLimit = 5 * 60 * 1000;

const rooms = new Map<string, Room>();
const connected = new Set<string>();

// The WebSocket channel owns the seat count. Only the last disconnect
// starts the grace period, even when one seat has multiple tabs.
export function setConnected(id: string, present: boolean, now: number) {
  const room = rooms.get(id);
  if (!room) return;
  if (present) connected.add(id);
  else connected.delete(id);
  room.seen = now;
}

function expired(id: string, room: Room, now: number) {
  return !connected.has(id) && now - room.seen >= idleLimit;
}

export function findRoom(id: string, now: number) {
  const room = rooms.get(id);
  if (room && expired(id, room, now)) {
    rooms.delete(id);
    return undefined;
  }
  // Only an authenticated player or a successful join refreshes activity.
  return room;
}

export function pruneRooms(now: number) {
  const before = rooms.size;
  for (const [id, existing] of rooms) {
    if (expired(id, existing, now)) rooms.delete(id);
  }
  return before - rooms.size;
}

export function registerRoom(room: Room, now: number) {
  pruneRooms(now);
  if (rooms.size >= capacity) return undefined;
  let id: string;
  do {
    id = randomBytes(6).toString("hex");
  } while (rooms.has(id));
  room.seen = now;
  rooms.set(id, room);
  return id;
}

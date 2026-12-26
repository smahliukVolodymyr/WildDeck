import type { IncomingMessage, Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { Room } from "@wild-deck/game";
import { findRoom, pruneRooms, setConnected } from "./rooms";
import { clientIp, limit } from "./limits";
import {
  dispatch,
  revision,
  snapshot,
  roomActions,
  type Command,
} from "./game";

export const maxBytes = 8192;
export function sameOrigin(req: IncomingMessage) {
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  try {
    const url = new URL(origin);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.origin === origin &&
      url.host === req.headers.host?.toLowerCase()
    );
  } catch {
    return false;
  }
}

const channels = new Map<string, Map<WebSocket, string>>();
function send(socket: WebSocket, data: unknown) {
  if (socket.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount > 256 * 1024) return socket.terminate();
  socket.send(JSON.stringify(data));
}
export function publish(id: string, r: Room, except?: WebSocket) {
  const peers = channels.get(id);
  if (!peers) return;
  for (const [socket, key] of peers) {
    if (socket === except) continue;
    const player = r.p.find((p) => p.key === key);
    if (player) send(socket, snapshot(id, r, player));
  }
}

function accept(socket: WebSocket, ip: string) {
  let session: { id: string; key: string } | undefined;
  const authTimeout = setTimeout(() => socket.close(1008), 6000);
  socket.on("error", () => socket.terminate());
  socket.on("close", () => {
    clearTimeout(authTimeout);
    if (!session) return;
    const peers = channels.get(session.id);
    peers?.delete(socket);
    if (!peers?.size) {
      channels.delete(session.id);
      setConnected(session.id, false, Date.now());
    }
  });
  socket.on("message", (raw, binary) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (binary) return socket.close(1003);
    let body: Command;
    try {
      body = JSON.parse(raw.toString());
    } catch {
      return socket.close(1007);
    }
    if (typeof body?.action !== "string") return socket.close(1008);
    if (!session) {
      const { id, key } = body;
      if (
        body.action !== "subscribe" ||
        typeof id !== "string" ||
        typeof key !== "string"
      )
        return socket.close(1008);
      const now = Date.now();
      const r = findRoom(id, now);
      const p = r?.p.find((p) => !p.bot && p.key === key);
      if (!p) return socket.close(1008);
      const peers = channels.get(id) ?? new Map<WebSocket, string>();
      if ([...peers.values()].filter((seat) => seat === key).length >= 8)
        return socket.close(1008);
      // A room without sockets may have missed a deadline.
      const before = revision(r);
      r.tick(now);
      if (before !== revision(r)) publish(id, r);
      clearTimeout(authTimeout);
      session = { id, key };
      peers.set(socket, key);
      channels.set(id, peers);
      setConnected(id, true, now);
      send(socket, snapshot(id, r, p));
      return;
    }
    if (!roomActions.has(body.action)) return socket.close(1008);
    // Bind all actions to the authenticated seat, including after a reconnect.
    let changed: Room | undefined;
    const result = dispatch({ ...body, ...session }, ip, (_, room) => {
      changed = room;
    });
    // A timer can advance before a rejected action. Its error reply carries
    // no snapshot, so the sender needs that update too.
    if (changed)
      publish(session.id, changed, result.status === 200 ? socket : undefined);
    send(socket, { ...result.data, reply: true });
  });
}

export function installLive(server: Server) {
  const ws = new WebSocketServer({
    noServer: true,
    maxPayload: maxBytes,
    perMessageDeflate: false,
  });
  const waiting = new WeakSet<WebSocket>();
  server.on("upgrade", (req, socket, head) => {
    if (req.url?.startsWith("/_next/hmr")) return; // Next handles its development socket.
    if (req.url !== "/live" || !sameOrigin(req)) return socket.destroy();
    const ip = clientIp(req);
    const wait = limit("connect", ip);
    if (wait || ws.clients.size >= 4096) {
      socket.on("error", () => socket.destroy());
      return socket.end(
        `HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\nRetry-After: ${wait || 1}\r\nContent-Length: 0\r\n\r\n`,
      );
    }
    ws.handleUpgrade(req, socket, head, (peer) => {
      peer.on("pong", () => waiting.delete(peer));
      accept(peer, ip);
    });
  });
  const heartbeat = setInterval(() => {
    pruneRooms(Date.now());
    for (const peer of ws.clients) {
      if (waiting.has(peer)) peer.terminate();
      else if (peer.readyState === WebSocket.OPEN) {
        waiting.add(peer);
        peer.ping();
      }
    }
  }, 25000);
  // A single scheduler handles bot reactions and turn deadlines, even without requests.
  const clock = setInterval(() => {
    const now = Date.now();
    for (const [id, peers] of channels) {
      const r = findRoom(id, now);
      if (!r) {
        for (const socket of peers.keys()) socket.close(1008);
        continue;
      }

      if (r.phase !== "play") continue;
      const before = revision(r);
      r.tick(now);
      if (before !== revision(r)) publish(id, r);
    }
  }, 150);
  server.on("close", () => {
    clearInterval(clock);
    clearInterval(heartbeat);
    for (const peer of ws.clients) peer.terminate();
    ws.close();
  });
}

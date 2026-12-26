import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Room } from "@wild-deck/game";

export type State = ReturnType<Room["view"]> & {
  id: string;
  key: string;
  live?: boolean;
};
type Response =
  State | { error: string; retryAfter?: number; expired?: "room" | "seat" };

export function useLive(
  state: State | undefined,
  receive: (data: State) => void,
  busy: () => boolean,
) {
  const id = state?.live ? state.id : undefined;
  const key = state?.key;
  const [connected, setConnected] = useState(false);
  const active = useRef<WebSocket | null>(null);
  const pending = useRef<{
    resolve: (data: Response) => void;
    reject: () => void;
  } | null>(null);
  const push = useEffectEvent(receive);
  const sending = useEffectEvent(busy);

  useEffect(() => {
    setConnected(false);
    if (!id || !key || typeof WebSocket === "undefined") return;
    let stopped = false;
    let socket: WebSocket;
    let timer: number;
    let delay = 500;
    function retry() {
      if (stopped) return;
      timer = window.setTimeout(connect, delay);
      delay = Math.min(15000, delay * 2);
    }
    function connect() {
      try {
        socket = new WebSocket(
          (location.protocol === "https:" ? "wss://" : "ws://") +
            location.host +
            "/live",
        );
      } catch {
        return retry();
      }
      timer = window.setTimeout(() => socket.close(), 7000);
      socket.onopen = () =>
        socket.send(JSON.stringify({ action: "subscribe", id, key }));
      socket.onmessage = (event) => {
        if (stopped || socket.readyState !== WebSocket.OPEN) return;
        const data = JSON.parse(event.data);
        if (data.reply) {
          pending.current?.resolve(data);
          return;
        }
        if (!active.current) {
          // Let an in-flight HTTP action finish before switching transports.
          if (sending() || data.id !== id || data.key !== key)
            return socket.close();
          clearTimeout(timer);
          active.current = socket;
          delay = 500;
          setConnected(true);
        }
        push(data);
      };
      socket.onclose = () => {
        clearTimeout(timer);
        if (stopped) return;
        active.current = null;
        pending.current?.reject();
        setConnected(false);
        retry();
      };
    }
    const offline = () => socket?.close();
    window.addEventListener("offline", offline);
    connect();
    return () => {
      stopped = true;
      window.removeEventListener("offline", offline);
      clearTimeout(timer);
      socket?.close();
      active.current = null;
      pending.current?.reject();
    };
  }, [id, key]);

  async function request(body: string): Promise<Response> {
    const socket = active.current;
    if (socket?.readyState !== 1) {
      const result = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(7000),
      });
      return result.json();
    }
    // Only one action can be outstanding. Never replay an unacknowledged move.
    const timer = setTimeout(() => {
      socket.close();
      pending.current?.reject();
    }, 7000);
    try {
      return await new Promise<Response>((resolve, reject) => {
        pending.current = { resolve, reject };
        socket.send(body);
      });
    } finally {
      clearTimeout(timer);
      pending.current = null;
    }
  }
  return { connected, active, request };
}

import { useEffect, useLayoutEffect, useRef, type PointerEvent } from "react";
import type { Room } from "@barva/game";
type State = ReturnType<Room["view"]>;
type Point = { x: number; y: number };
function center(el: Element): Point {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
function reduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
const easing = "cubic-bezier(.22,.8,.28,1)";
function fly(el: HTMLElement, from: Point, delay = 0) {
  const to = center(el);
  el.animate(
    [
      {
        transform: `translate(${from.x - to.x}px,${from.y - to.y}px) rotate(-12deg) scale(.76)`,
        opacity: 0.45,
      },
      { transform: "none", opacity: 1 },
    ],
    { duration: 410, easing, delay, fill: "backwards" },
  );
}
export function useCardMotion(s: State | undefined) {
  const board = useRef<HTMLElement>(null);
  const previous = useRef<State | undefined>(undefined);
  const starts = useRef(new Map<number, Point>());
  const release = useRef<(() => void) | undefined>(undefined);
  const suppress = useRef(false);
  const dropPoint = useRef<Point | undefined>(undefined);
  function capture() {
    const root = board.current;
    if (!root) return;
    starts.current.clear();
    root
      .querySelectorAll<HTMLElement>("[data-card]")
      .forEach((el) => starts.current.set(Number(el.dataset.card), center(el)));
  }
  useLayoutEffect(() => {
    const root = board.current,
      old = previous.current;
    previous.current = s;
    if (
      !root ||
      !s ||
      s.phase !== "play" ||
      old?.phase !== "play" ||
      s.rev === old.rev ||
      reduced()
    )
      return;
    const drawn = root.querySelector(".back"),
      top = root.querySelector<HTMLElement>(".table > .card");
    const actor = root.querySelectorAll(".people > div")[old.turn];
    if (top && s.top !== old.top) {
      const from =
        dropPoint.current ??
        starts.current.get(s.top) ??
        (actor && center(actor));
      if (from) fly(top, from);
    }
    dropPoint.current = undefined;
    const hand = root.querySelector<HTMLElement>(".hand");
    let added = 0;
    if (hand && drawn) {
      const origin = center(drawn);
      hand.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => {
        const pos = starts.current.get(Number(el.dataset.card));
        if (!pos) {
          const card = el.querySelector<HTMLElement>(".card")!;
          const dest = card.getBoundingClientRect();
          if (dest.right <= 0 || dest.left >= window.innerWidth) return;
          const clone = card.cloneNode(true) as HTMLElement;
          clone.classList.add("drag-card");
          clone.setAttribute("aria-hidden", "true");
          Object.assign(clone.style, {
            left: dest.left + "px",
            top: dest.top + "px",
            width: dest.width + "px",
            height: dest.height + "px",
            fontSize: getComputedStyle(card).fontSize,
          });
          document.body.append(clone);
          const delay = Math.min(added++, 5) * 60;
          card.animate([{ opacity: 0 }, { opacity: 0 }], {
            duration: 410 + delay,
          });
          fly(clone, origin, delay);
          setTimeout(() => clone.remove(), 410 + delay);
        } else {
          const dx = pos.x - center(el).x;
          if (Math.abs(dx) > 1)
            el.animate([{ translate: dx + "px 0" }, { translate: "0 0" }], {
              duration: 300,
              easing,
            });
        }
      });
    }
  }, [s?.rev, s?.phase]);
  useEffect(() => () => release.current?.(), [s?.rev, s?.phase]);
  function begin(e: PointerEvent<HTMLButtonElement>, play: () => void) {
    if (e.button !== 0 || !e.isPrimary || release.current) return;
    const button = e.currentTarget,
      source = button.querySelector<HTMLElement>(".card")!,
      target = board.current?.querySelector<HTMLElement>(".table > .card");
    if (!target) return;
    const x = e.clientX,
      y = e.clientY,
      id = e.pointerId;
    let ghost: HTMLElement | undefined;
    suppress.current = false;
    button.setPointerCapture(id);
    function inside(event: globalThis.PointerEvent) {
      const r = target!.getBoundingClientRect();
      const pad = 22;
      return (
        event.clientX >= r.left - pad &&
        event.clientX <= r.right + pad &&
        event.clientY >= r.top - pad &&
        event.clientY <= r.bottom + pad
      );
    }
    function move(event: globalThis.PointerEvent) {
      if (event.pointerId !== id) return;
      if (!ghost) {
        if (Math.hypot(event.clientX - x, event.clientY - y) < 8) return;
        const style = getComputedStyle(source);
        ghost = source.cloneNode(true) as HTMLElement;
        ghost.classList.add("drag-card");
        ghost.setAttribute("aria-hidden", "true");
        Object.assign(ghost.style, {
          width: style.width,
          height: style.height,
          fontSize: style.fontSize,
          borderRadius: style.borderRadius,
        });
        document.body.append(ghost);
        button.classList.add("drag-source");
        target!.classList.add("drop-zone");
        suppress.current = true;
      }
      ghost.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0) translate(-50%,-50%) rotate(-6deg)`;
      target!.classList.toggle("drop-ready", inside(event));
    }
    function cleanup() {
      button.removeEventListener("pointermove", move);
      button.removeEventListener("pointerup", end);
      button.removeEventListener("lostpointercapture", cleanup);
      button.removeEventListener("pointercancel", cleanup);
      window.removeEventListener("blur", cleanup);
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
      ghost?.remove();
      button.classList.remove("drag-source");
      target!.classList.remove("drop-zone", "drop-ready");
      release.current = undefined;
    }
    function end(event: globalThis.PointerEvent) {
      if (event.pointerId !== id) return;
      const valid = ghost && inside(event);
      const from = ghost && center(ghost);
      cleanup();
      if (valid) {
        dropPoint.current = from;
        play();
      } else if (from && !reduced()) fly(source, from);
    }
    release.current = cleanup;
    button.addEventListener("pointermove", move);
    button.addEventListener("pointerup", end);
    button.addEventListener("pointercancel", cleanup);
    button.addEventListener("lostpointercapture", cleanup);
    window.addEventListener("blur", cleanup);
  }
  return { board, capture, begin, suppress, dropPoint };
}

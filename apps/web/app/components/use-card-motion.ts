import { useEffect, useLayoutEffect, useRef, type PointerEvent } from "react";
import type { Room } from "@wild-deck/game";
type State = ReturnType<Room["view"]>;
type Point = { x: number; y: number };
type Origin = Point & {
  slotX: number;
  width: number;
  order: number;
  face: HTMLElement;
};
function center(el: Element): Point {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
const motionQuery = "(prefers-reduced-motion: reduce)";
const reduced = () => window.matchMedia(motionQuery).matches;
const easing = "cubic-bezier(.22,.8,.28,1)";
const playDuration = 940;
const dealDuration = 530;

// A separate visual layer keeps the hand's native horizontal scrolling and
// pointer targets stable while a card crosses the edge of the scrollport.
function floatingCard(face: HTMLElement, destination: HTMLElement) {
  const clone = face.cloneNode(true) as HTMLElement;
  const rect = destination.getBoundingClientRect();
  const style = getComputedStyle(destination);
  clone.classList.remove("drop-ready", "drop-zone");
  clone.classList.add("drag-card");
  clone.setAttribute("aria-hidden", "true");
  Object.assign(clone.style, {
    left: rect.left + "px",
    top: rect.top + "px",
    width: rect.width + "px",
    height: rect.height + "px",
    fontSize: style.fontSize,
    borderRadius: style.borderRadius,
    borderWidth: style.borderWidth,
    opacity: "1",
    pointerEvents: "none",
  });
  document.body.append(clone);
  return clone;
}
function flight(
  from: Point,
  to: Point,
  scale: number,
  settle: boolean,
): Keyframe[] {
  const dx = from.x - to.x,
    dy = from.y - to.y;
  const tilt = dx < 0 ? -1 : 1;
  const lift = settle ? 3 : Math.min(58, Math.hypot(dx, dy) * 0.21);
  const pose = (x: number, y: number, rot: number, size: number) =>
    `translate3d(${x}px,${y}px,0) rotate(${rot * tilt}deg) scale(${size})`;

  if (!settle)
    return [
      {
        transform: pose(dx, dy, 0, scale),
        easing: "cubic-bezier(.2,.52,.48,.86)",
      },
      {
        offset: 0.46,
        transform: pose(
          dx * 0.28 + tilt * lift * 0.22,
          dy * 0.28 - lift * 0.48,
          5,
          1.06,
        ),
        easing: "cubic-bezier(.22,.55,.3,1)",
      },
      { offset: 0.86, transform: pose(0, 0, -0.6, 0.995), easing: "ease-out" },
      { transform: pose(0, 0, 0, 1) },
    ];
  return [
    {
      offset: 0,
      transform: pose(dx, dy, -5, scale),
      easing: "cubic-bezier(.31,.04,.62,.64)",
    },
    {
      offset: 0.42,
      transform: pose(
        dx * 0.52 + tilt * lift * 0.25,
        dy * 0.52 - lift,
        1,
        1.02,
      ),
      easing: "cubic-bezier(.28,.42,.44,1)",
    },
    { offset: 0.84, transform: pose(0, 0, -1, 0.985), easing: "ease-out" },
    { offset: 1, transform: "none" },
  ];
}
export function useCardMotion(s: State | undefined) {
  const board = useRef<HTMLElement>(null);
  const previous = useRef<State | undefined>(undefined);
  const starts = useRef(new Map<number, Origin>());
  const previousFace = useRef<HTMLElement | null>(null);
  const release = useRef<(() => void) | undefined>(undefined);
  const suppress = useRef(false);
  const dropPoint = useRef<Point | undefined>(undefined);

  // Start the visible flight on input. The server still owns the move.
  const pending = useRef<{
    id: number;
    source: HTMLElement;
    clone: HTMLElement;
    animation: Animation;
    from: Point;
    scale: number;
  } | null>(null);
  function cancelLaunch() {
    const p = pending.current;
    if (!p) return;
    p.animation.cancel();
    p.clone.remove();
    p.source.style.removeProperty("visibility");
    pending.current = null;
  }
  useEffect(() => cancelLaunch, []);
  function launch(id: number) {
    if (dropPoint.current || reduced()) return;
    const source = board.current?.querySelector<HTMLElement>(
      '[data-card="' + id + '"]',
    );
    const face = source?.querySelector<HTMLElement>(".card");
    const top = board.current?.querySelector<HTMLElement>(".table > .card");
    if (!source || !face || !top) return;
    cancelLaunch();
    const from = center(face),
      scale = face.offsetWidth / top.offsetWidth;
    const clone = floatingCard(face, top);
    const animation = clone.animate(flight(from, center(top), scale, false), {
      duration: playDuration,
      fill: "both",
    });
    source.style.visibility = "hidden";
    pending.current = { id, source, clone, animation, from, scale };
  }
  function capture() {
    const root = board.current;
    if (!root) return;
    starts.current.clear();
    previousFace.current = root.querySelector(".table > .card");
    if (reduced()) return;
    const viewport = root.querySelector(".hand")?.getBoundingClientRect();
    root.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => {
      const face = el.querySelector<HTMLElement>(".card");
      if (!face) return;
      const point = center(el);
      const slotX = point.x;
      const width = el.offsetWidth;
      if (viewport)
        point.x = Math.min(
          viewport.right - width / 2,
          Math.max(viewport.left + width / 2, point.x),
        );
      starts.current.set(Number(el.dataset.card), {
        ...point,
        slotX,
        width,
        face,
        order: Number(el.querySelector(".absolute")?.textContent ?? 0),
      });
    });
  }
  useLayoutEffect(() => {
    const root = board.current,
      old = previous.current,
      drop = dropPoint.current;

    const preview = pending.current;
    const elapsed =
      preview?.id === s?.top ? Number(preview?.animation.currentTime ?? 0) : 0;
    cancelLaunch();
    previous.current = s;
    dropPoint.current = undefined;
    if (
      !root ||
      !s ||
      s.phase !== "play" ||
      old?.phase !== "play" ||
      s.rev === old.rev ||
      reduced()
    )
      return;
    const animations: Animation[] = [];
    const floating: HTMLElement[] = [];
    const hand = root.querySelector<HTMLElement>(".hand");
    const drawn = root.querySelector(".back");
    const top = root.querySelector<HTMLElement>(".table > .card");
    const actor = root.querySelectorAll(".people > div")[old.turn];
    const media = window.matchMedia(motionQuery);
    function clear() {
      animations.forEach((a) => a.cancel());
      floating.forEach((el) => el.remove());
      window.removeEventListener("resize", clear);
      media.removeEventListener("change", clear);
      hand?.removeEventListener("scroll", clearHand);
    }
    function animate(
      el: HTMLElement,
      frames: Keyframe[],
      duration: number,
      delay = 0,
    ) {
      const animation = el.animate(frames, {
        duration,
        delay,
        fill: "backwards",
      });
      animations.push(animation);
      return animation;
    }
    function transfer(
      face: HTMLElement,
      destination: HTMLElement,
      from: Point,
      scale: number,
      duration: number,
      delay: number,
      settle = false,
    ) {
      const clone = floatingCard(face, destination);
      floating.push(clone);
      const animation = animate(
        clone,
        flight(from, center(destination), scale, settle),
        duration,
        delay,
      );
      animation.onfinish = () => clone.remove();
    }
    function hold(destination: HTMLElement, duration: number) {
      animate(destination, [{ opacity: 0 }, { opacity: 0 }], duration);
    }
    if (top && s.top !== old.top) {
      const local = starts.current.get(s.top);
      const from = (local && drop) ?? local ?? (actor && center(actor));
      if (from) {
        // Disable the generic CSS deal effect so its translation doesn't move
        // the landing point or cause a second flash at the end of the flight.
        top.style.animation = "none";
        const dragged = !!(local && drop);
        const duration = dragged ? 230 : playDuration;
        const progress = Math.min(elapsed, duration - 1);
        const group =
          local && !dragged
            ? [...starts.current.entries()]
                .filter(
                  ([id, origin]) =>
                    id !== s.top && origin.order > 0 && !s.hand.includes(id),
                )
                .sort((a, b) => a[1].order - b[1].order)
            : [];
        const stagger = Math.min(90, 240 / Math.max(1, group.length));
        const delay = stagger * group.length;
        if (previousFace.current) {
          const prior = floatingCard(previousFace.current, top);
          floating.push(prior);
          const fade = animate(
            prior,
            [{ opacity: 1 }, { opacity: 0 }],
            135,
            duration * 0.78 - progress,
          );
          fade.onfinish = () => prior.remove();
        }
        group.forEach(([, start], i) =>
          transfer(
            start.face,
            top,
            start,
            start.width / top.offsetWidth,
            duration,
            stagger * i,
          ),
        );
        hold(top, duration + delay - progress);
        transfer(
          top,
          top,
          progress && preview ? preview.from : from,
          progress && preview
            ? preview.scale
            : local
              ? local.width / top.offsetWidth
              : 0.46,
          duration,
          delay - progress,
          dragged,
        );
      }
    }
    // A row may snap automatically after playing from the far end. Only
    // invalidate hand geometry in that case, keeping the discard in flight.
    const pileAnimations = animations.length;
    const pileCards = floating.length;
    function clearHand() {
      animations.slice(pileAnimations).forEach((a) => a.cancel());
      floating.slice(pileCards).forEach((el) => el.remove());
      hand?.removeEventListener("scroll", clearHand);
    }
    if (hand && drawn) {
      const origin = center(drawn);
      const bounds = hand.getBoundingClientRect();
      let added = 0;
      hand.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => {
        const pos = starts.current.get(Number(el.dataset.card));
        if (!pos) {
          const card = el.querySelector<HTMLElement>(".card");
          if (!card) return;
          card.style.animation = "none";
          const dest = card.getBoundingClientRect();
          if (dest.right <= bounds.left || dest.left >= bounds.right) return;
          const delay = Math.min(added++, 5) * 65;
          hold(card, dealDuration + delay);
          transfer(card, card, origin, 0.85, dealDuration, delay);
        } else {
          const dx = pos.slotX - center(el).x;
          if (Math.abs(dx) > 1 && Math.abs(dx) < bounds.width)
            animate(
              el,
              [{ translate: dx + "px 0", easing }, { translate: "0 0" }],
              360,
              100,
            );
        }
      });
    }
    if (!animations.length) return;
    media.addEventListener("change", clear);
    window.addEventListener("resize", clear);
    hand?.addEventListener("scroll", clearHand, { passive: true });
    return clear;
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
      } else if (from && !reduced())
        source.animate(flight(from, center(source), 1, true), {
          duration: 260,
        });
    }
    release.current = cleanup;
    button.addEventListener("pointermove", move);
    button.addEventListener("pointerup", end);
    button.addEventListener("pointercancel", cleanup);
    button.addEventListener("lostpointercapture", cleanup);
    window.addEventListener("blur", cleanup);
  }
  return { board, capture, begin, suppress, launch, cancelLaunch };
}

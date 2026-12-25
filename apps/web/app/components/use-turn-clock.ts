import { useLayoutEffect, useState } from "react";
import type { Room } from "@wild-deck/game";

export function useTurnClock(state: ReturnType<Room["view"]> | undefined) {
  const [seconds, setSeconds] = useState(0);
  const deadline = state?.phase === "play" ? state.deadline : undefined;
  // Anchor once per deadline so a poll or card animation cannot restart the clock.
  useLayoutEffect(() => {
    if (!deadline || !state) return;
    const end = performance.now() + deadline - state.serverNow;
    let timer: number | undefined;
    function update() {
      window.clearTimeout(timer);
      const remaining = Math.max(0, end - performance.now());
      const left = Math.ceil(remaining / 1000);
      setSeconds(left);
      if (left > 0)
        timer = window.setTimeout(
          update,
          Math.ceil(remaining - (left - 1) * 1000),
        );
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [deadline]);
  return deadline ? seconds : (state?.left ?? 0);
}

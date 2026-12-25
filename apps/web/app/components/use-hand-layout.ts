import { useLayoutEffect, useRef } from "react";

// Keep full card slots in view at rest, including after rotating the device.
export function useHandLayout(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    const first = row?.querySelector<HTMLElement>(".card");
    if (!row || !first) return;
    const measure = () => {
      const width = row.clientWidth;
      const card = parseFloat(getComputedStyle(first).width);
      if (!card || !width) return;
      const minimum = width < 600 ? 8 : 12;
      const slots = Math.max(
        1,
        Math.floor((width - 16 + minimum) / (card + minimum)),
      );
      const gap =
        count > slots && slots > 1
          ? (width - 16 - slots * card) / (slots - 1)
          : minimum;
      row.style.columnGap = gap + "px";
      row.dataset.scrollable = String(count > slots);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(first);
    measure();
    return () => observer.disconnect();
  }, [count]);
  return ref;
}

import { useLayoutEffect, useRef } from "react";
import { fmt } from "../model";

// Keep the final figure in the document for layout, copying and screen readers.
// Only the temporary, presentation-only layer changes during the count.
export function CountUp({
  value,
  format = fmt,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const overlay = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = overlay.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (
      !node ||
      !Number.isFinite(value) ||
      !value ||
      motion.matches ||
      !("IntersectionObserver" in window)
    )
      return;

    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      node.textContent = format(0);
      const start = performance.now() + 80;
      const duration = Math.abs(value) < 10 ? 520 : 780;
      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        if (t === 1) return finish();
        const progress = Math.abs(value) < 10 ? t : 1 - (1 - t) ** 3;
        const current = Number.isInteger(value)
          ? Math.round(value * progress)
          : Math.trunc(value * progress * 100) / 100;
        node.textContent = format(current || 0);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    const finish = () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", finish);
      node.textContent = "";
    };
    observer.observe(node);
    motion.addEventListener("change", finish);
    return finish;
  }, [value, format]);

  return (
    <data className="count-up" value={value}>
      <span ref={overlay} aria-hidden="true" />
      <span>{format(value)}</span>
    </data>
  );
}

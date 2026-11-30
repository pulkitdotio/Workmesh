"use client";

import { useEffect, useRef } from "react";

export function ExecutionLead() {
  const heading = useRef<HTMLElement>(null);
  const shade = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const lead = heading.current;
    const curtain = shade.current;
    if (!lead || !curtain) return;
    const desktop = matchMedia(
      "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
    );
    let visible = false;
    let frame = 0;
    let progress = 0;
    let previousTime = 0;

    function position() {
      // Outcrowd's desktop composition scales to 1536px. Anchor its reveal
      // to our heading so changing the cards below cannot shift the entrance.
      const scale = Math.min(document.documentElement.clientWidth, 1536);
      return (
        (innerHeight + scale * 0.183 - lead!.getBoundingClientRect().top) /
        (innerHeight + scale * 2.19)
      );
    }

    function paint() {
      const opacity = Math.max(0, Math.min(1, (progress - 0.12) / 0.08));
      const sweep = Math.max(0, Math.min(1, (progress - 0.12) / 0.11));
      lead!.style.opacity = String(opacity);
      curtain!.style.transform = `translateY(${-49 + 87 * sweep}%)`;
    }

    function advance(time: number) {
      frame = 0;
      const target = position();
      const elapsed = previousTime ? time - previousTime : 1000 / 60;
      previousTime = time;
      // Match the half-distance-per-frame scrub at any display refresh rate.
      progress +=
        (target - progress) * (1 - Math.pow(0.5, elapsed / (1000 / 60)));
      if (Math.abs(target - progress) < 0.0001) progress = target;
      paint();
      if (progress !== target) frame = requestAnimationFrame(advance);
      else previousTime = 0;
    }

    function schedule() {
      if (visible && desktop.matches && !frame)
        frame = requestAnimationFrame(advance);
    }

    function sync() {
      cancelAnimationFrame(frame);
      frame = previousTime = 0;
      if (desktop.matches) {
        progress = position();
        paint();
        curtain!.hidden = false;
      } else {
        lead!.style.removeProperty("opacity");
        curtain!.hidden = true;
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting);
        sync();
      },
      { rootMargin: "128px 0px" },
    );
    sync();
    observer.observe(lead);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", sync);
    desktop.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", sync);
      desktop.removeEventListener("change", sync);
      lead.style.removeProperty("opacity");
      curtain.hidden = true;
    };
  }, []);

  return (
    <header className="wm-execution-lead" ref={heading}>
      <h2 id="execution-heading">Execution</h2>
      <p>
        See what’s holding up a release and find the people and decisions behind
        the work.
      </p>
      <span
        className="wm-execution-shade"
        ref={shade}
        hidden
        aria-hidden="true"
      />
    </header>
  );
}

"use client";

import Lenis from "lenis";
import { useEffect, useRef } from "react";

export function CardLighting() {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = marker.current?.closest<HTMLElement>(".landing-dark");
    if (!root) return;
    const motion = matchMedia(
      "(prefers-reduced-motion: no-preference) and (any-pointer: fine)",
    );
    let lenis: Lenis | undefined;
    let scrollFrame = 0;
    function advance(time: number) {
      scrollFrame = 0;
      lenis?.raf(time);
      if (lenis?.isScrolling === "smooth") {
        scrollFrame = requestAnimationFrame(advance);
      }
    }
    function syncScrolling() {
      if (motion.matches && !lenis) {
        lenis = new Lenis({
          smoothWheel: true,
          syncTouch: false,
          lerp: 0.076,
          wheelMultiplier: 0.6,
          stopInertiaOnNavigate: true,
        });
        lenis.on("virtual-scroll", ({ event, deltaY }) => {
          if (!lenis || event.type !== "wheel" || event.ctrlKey || !deltaY)
            return;
          // Cancel the old destination when a gesture changes direction.
          if ((lenis.targetScroll - lenis.animatedScroll) * deltaY < 0)
            interrupt();
          if (!scrollFrame) {
            // Rebase the clock after idle time before Lenis consumes this input.
            lenis.raf(Number(document.timeline.currentTime));
            scrollFrame = requestAnimationFrame(advance);
          }
        });
      } else if (!motion.matches && lenis) {
        cancelAnimationFrame(scrollFrame);
        scrollFrame = 0;
        lenis.destroy();
        lenis = undefined;
      }
    }
    function interrupt() {
      if (lenis?.isScrolling === "smooth") {
        lenis.scrollTo(lenis.actualScroll, { immediate: true, force: true });
      }
    }
    function focusLink(event: FocusEvent) {
      interrupt();
      const link = event.target;
      if (link instanceof HTMLElement && link.matches(":is(.landing-dark, .seascape-footer) a:focus-visible")) {
        link.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    }
    syncScrolling();
    motion.addEventListener("change", syncScrolling);
    window.addEventListener("keydown", interrupt);
    window.addEventListener("focusin", focusLink);
    window.addEventListener("hashchange", interrupt);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.toggleAttribute("data-in-view", entry.isIntersecting);
        }
      },
      { rootMargin: "64px 0px" },
    );
    const scenes = root.querySelectorAll(
      ".wm-statement,.wm-fact,.wm-stage-track,.wm-reveal,.wm-path-art,.wm-panel",
    );
    scenes.forEach((scene) => observer.observe(scene));
    // Let the reader see the illustration before its opening animation plays.
    const artObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.intersectionRatio >= 0.4)
            entry.target.setAttribute("data-in-view", "");
          else if (!entry.isIntersecting)
            entry.target.removeAttribute("data-in-view");
        }
      },
      { threshold: [0, 0.4] },
    );
    const illustrations = root.querySelectorAll("[data-motion-art]");
    illustrations.forEach((art) => artObserver.observe(art));
    let lightFrame = 0;
    let latestPointer: PointerEvent;
    function light(event: PointerEvent) {
      if (event.pointerType !== "mouse" || lenis?.isScrolling === "smooth")
        return;
      latestPointer = event;
      if (!lightFrame) lightFrame = requestAnimationFrame(paintLight);
    }
    function paintLight() {
      lightFrame = 0;
      const event = latestPointer;
      if (!(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>(
        ".wm-panel, .wm-fact-face",
      );
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--light-x", `${event.clientX - rect.left}px`);
      card.style.setProperty("--light-y", `${event.clientY - rect.top}px`);
    }
    root.addEventListener("pointermove", light, { passive: true });
    return () => {
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(lightFrame);
      motion.removeEventListener("change", syncScrolling);
      window.removeEventListener("keydown", interrupt);
      window.removeEventListener("focusin", focusLink);
      window.removeEventListener("hashchange", interrupt);
      lenis?.destroy();
      observer.disconnect();
      artObserver.disconnect();
      illustrations.forEach((art) => art.removeAttribute("data-in-view"));
      scenes.forEach((scene) => scene.removeAttribute("data-in-view"));
      root.removeEventListener("pointermove", light);
    };
  }, []);
  return <span hidden ref={marker} />;
}

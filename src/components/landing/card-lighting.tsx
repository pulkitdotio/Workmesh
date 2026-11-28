"use client";

import Lenis from "lenis";
import { useEffect, useRef } from "react";

// Activate scroll timelines only while their composition is on screen.
export function CardLighting() {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = marker.current?.closest<HTMLElement>(".landing-dark");
    if (!root) return;
    const motion = matchMedia(
      "(prefers-reduced-motion: no-preference) and (any-pointer: fine)",
    );
    let inMiddle = false;
    let lenis: Lenis | undefined;
    function syncScrolling() {
      if (inMiddle && motion.matches && !lenis) {
        lenis = new Lenis({
          eventsTarget: root!,
          smoothWheel: true,
          syncTouch: false,
          lerp: 0.105,
          autoRaf: true,
          stopInertiaOnNavigate: true,
        });
      } else if ((!inMiddle || !motion.matches) && lenis) {
        lenis.destroy();
        lenis = undefined;
      }
    }
    function interrupt() {
      if (lenis?.isScrolling === "smooth") {
        lenis.scrollTo(lenis.actualScroll, { immediate: true, force: true });
      }
    }
    // A zero-area contact at the hero seam counts as an intersection.
    const visibility = new IntersectionObserver(
      ([entry]) => {
        inMiddle = !!entry?.isIntersecting;
        syncScrolling();
      },
      { rootMargin: "-1px 0px" },
    );
    visibility.observe(root);
    motion.addEventListener("change", syncScrolling);
    window.addEventListener("keydown", interrupt);
    window.addEventListener("focusin", interrupt);
    window.addEventListener("hashchange", interrupt);

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        entry.target.toggleAttribute("data-in-view", entry.isIntersecting);
      }
    });
    const scenes = root.querySelectorAll(
      ".wm-statement,.wm-fact,.wm-stage-track,.wm-reveal,.wm-path-art",
    );
    scenes.forEach((scene) => observer.observe(scene));
    function light(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !(event.target instanceof Element))
        return;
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
      visibility.disconnect();
      motion.removeEventListener("change", syncScrolling);
      window.removeEventListener("keydown", interrupt);
      window.removeEventListener("focusin", interrupt);
      window.removeEventListener("hashchange", interrupt);
      lenis?.destroy();
      observer.disconnect();
      scenes.forEach((scene) => scene.removeAttribute("data-in-view"));
      root.removeEventListener("pointermove", light);
    };
  }, []);
  return <span hidden ref={marker} />;
}

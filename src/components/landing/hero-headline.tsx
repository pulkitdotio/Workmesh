"use client";

import { useEffect, useState } from "react";

export function HeroHeadline() {
  const [settled, setSettled] = useState(false);
  const [openingComplete, setOpeningComplete] = useState(false);
  useEffect(() => {
    // Also covers an entrance that finished before React hydrated.
    const timer = window.setTimeout(
      () => setSettled(true),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1850,
    );
    const openingTimer = window.setTimeout(
      () => setOpeningComplete(true),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 2350,
    );
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(openingTimer);
    };
  }, []);

  return (
    <h1
      id="hero-heading"
      data-opening-complete={openingComplete || undefined}
      onAnimationEnd={(event) => {
        if (
          event.target instanceof HTMLElement &&
          event.target.dataset.heroLast
        ) {
          setSettled(true);
        }
      }}
    >
      {settled ? (
        <>
          <span>Turn ideas into </span>
          <span>execution with AI.</span>
        </>
      ) : (
        [
          ["Turn", "ideas", "into"],
          ["execution", "with", "AI."],
        ].map((line, row) => (
          <span key={row}>
            {line.map((word, column) => (
              <span key={word}>
                <span
                  className="hero-word"
                  data-hero-last={
                    row === 1 && column === 2 ? "true" : undefined
                  }
                  style={{
                    animationDelay: `${350 + (row * 3 + column) * 80}ms`,
                  }}
                >
                  {word}
                </span>
                {column < 2 || row === 0 ? " " : ""}
              </span>
            ))}
          </span>
        ))
      )}
    </h1>
  );
}

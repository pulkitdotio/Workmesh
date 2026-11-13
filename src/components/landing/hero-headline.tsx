"use client";

import { useEffect, useState } from "react";

export function HeroHeadline() {
  const [openingComplete, setOpeningComplete] = useState(false);
  useEffect(() => {
    const openingTimer = window.setTimeout(
      () => setOpeningComplete(true),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 2075,
    );
    return () => {
      window.clearTimeout(openingTimer);
    };
  }, []);

  return (
    <h1 id="hero-heading" data-opening-complete={openingComplete || undefined}>
      {[
        ["Turn", "ideas", "into"],
        ["execution", "with", "AI."],
      ].map((line, row) => (
        <span key={row}>
          {line.map((word, column) => (
            <span key={word}>
              <span
                className="hero-word"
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
      ))}
    </h1>
  );
}

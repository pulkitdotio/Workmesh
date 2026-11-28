import type { CSSProperties } from "react";
import { TaskGlyph } from "./product-scenes";
import { CardLighting } from "./card-lighting";

const statement =
  "An approved plan gives every task an owner, a due date and a place in the project.";
const overview = [
  ["Owners", "Give each task a person to turn to for a decision or an update."],
  ["Timing", "Set a due date so the team knows when the next handoff is due."],
  ["Progress", "Track work from to do through in progress to done."],
  ["Handoffs", "Connect each task to the work that has to finish first."],
] as const;

// Keep words intact at line breaks while the letters brighten in reading order.
const words = Array.from(statement.matchAll(/\S+/g), (match) => ({
  text: match[0],
  start: match.index,
}));

export function ProductPreview() {
  return (
    <section
      id="product"
      tabIndex={-1}
      aria-labelledby="product-heading"
      className="wm-overview"
    >
      <h2 id="product-heading" className="wm-statement" aria-label={statement}>
        {words.map(({ text, start }) => (
          <span aria-hidden="true" key={start}>
            <span className="wm-word">
              {Array.from(text, (char, i) => (
                <span
                  className="wm-letter"
                  key={i}
                  style={
                    {
                      "--order": (start + i) / (statement.length - 1),
                    } as CSSProperties
                  }
                >
                  {char}
                </span>
              ))}
            </span>{" "}
          </span>
        ))}
      </h2>
      <ul className="wm-facts" aria-label="What you can track on a task">
        {overview.map(([title, description], i) => (
          <li className="wm-fact" key={title}>
            <div className="wm-fact-face">
              <div className="wm-fact-token" aria-hidden="true">
                <TaskGlyph index={i} />
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ul>
      <CardLighting />
    </section>
  );
}

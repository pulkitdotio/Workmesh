import type { CSSProperties } from "react";
import { StageArt } from "./product-scenes";

const stages = [
  {
    title: "Write the brief",
    body: "Describe what the team needs to deliver and which constraints it should plan around.",
    detail: "Include the outcome and what counts as finished.",
  },
  {
    title: "Review the proposal",
    body: "AI drafts the tasks and the order they depend on one another. An owner or admin reviews the proposal before work begins.",
    detail: "Check that each prerequisite comes before the work it unlocks.",
  },
  {
    title: "Make the decision",
    body: "Approval creates the proposed tasks and dependencies in the project. Rejection closes the proposal without creating work.",
    detail:
      "Assign owners, set due dates and follow the approved work through release.",
  },
] as const;

export function Planning() {
  return (
    <section
      id="how-it-works"
      className="wm-planning"
      tabIndex={-1}
      aria-labelledby="planning-heading"
    >
      <header className="wm-stage-heading">
        <h2 id="planning-heading" className="wm-reveal">
          From brief to approved work
        </h2>
      </header>
      <div className="wm-stage-track">
        <ol className="wm-stage-pin" role="list">
          {stages.map((stage, index) => (
            <li
              className="wm-stage"
              style={{ "--stage": index } as CSSProperties}
              key={stage.title}
            >
              <div className="wm-stage-shelf">
                <div className="wm-frame">
                  <StageArt index={index} />
                </div>
              </div>
              <div className="wm-stage-note">
                <h3>{stage.title}</h3>
                <p>{stage.body}</p>
                <p>{stage.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

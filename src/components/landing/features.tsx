import {
  ArrowDownIcon,
  ArrowRightIcon,
  CaretRightIcon,
  CircleHalfIcon,
  CircleIcon,
  FileTextIcon,
  GitBranchIcon,
  LockSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import { dependencyPath, knowledgeExcerpt, previewTasks } from "./fixtures";

export function Planning() {
  return (
    <section
      className="planning-story"
      id="how-it-works"
      aria-labelledby="planning-heading"
      tabIndex={-1}
    >
      <div className="landing-container">
        <div className="planning-lead">
          <h2 id="planning-heading">
            A plan worth reviewing. <br />A decision that stays yours.
          </h2>
          <p>
            Give AI the brief. Get a structured proposal with tasks and
            dependencies, ready for a human decision.
          </p>
        </div>
        <ol className="review-sequence" aria-label="Planning workflow">
          {["Brief", "Proposal", "Review", "Approval"].map((step, index) => (
            <li key={step}>
              <span className="sequence-index">{index + 1}</span>
              <span>{step}</span>
              {index < 3 && <ArrowRightIcon size={16} aria-hidden="true" />}
            </li>
          ))}
        </ol>
        <div
          className="review-scene"
          aria-label="Illustrative AI proposal awaiting human review"
        >
          <div className="brief-pane">
            <span className="scene-label">Your project brief</span>
            <h3>Onboarding launch</h3>
            <p>
              “Plan an onboarding launch with an authentication API, frontend
              integration, QA, and a release.”
            </p>
            <div className="brief-purpose">
              <FileTextIcon size={18} aria-hidden="true" />
              <span>
                One brief.
                <br />A connected execution plan.
              </span>
            </div>
          </div>
          <div className="proposal-pane">
            <div className="proposal-heading">
              <h3>Proposed work</h3>
              <span className="scene-status">
                <CircleIcon size={14} aria-hidden="true" /> Pending review
              </span>
            </div>
            <div className="proposal-columns" aria-hidden="true">
              <span>Proposed task</span>
              <span>Prerequisite</span>
            </div>
            <ol className="proposal-items">
              {previewTasks.map((task, index) => (
                <li key={task.id}>
                  <div>
                    <span className="proposal-order">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <strong>{task.title}</strong>
                  </div>
                  <span>
                    {index === 0
                      ? "Ready to start"
                      : previewTasks[index - 1]?.title}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="approval-boundary">
            <LockSimpleIcon size={24} aria-hidden="true" />
            <div>
              <h4>Human approval is the boundary.</h4>
              <p>No tasks created until an owner or admin approves.</p>
            </div>
            <span>
              Then the project, tasks and dependencies are created together.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Dependencies() {
  return (
    <section
      className="dependency-story"
      id="features"
      aria-labelledby="risks-heading"
      tabIndex={-1}
    >
      <div className="landing-container">
        <div className="dependency-lead">
          <h2 id="risks-heading">See what a blocker changes.</h2>
          <p>
            A late prerequisite can reach all the way to launch. Follow the
            dependency chain and see exactly which work is exposed.
          </p>
        </div>
        <div
          className="dependency-map"
          aria-label="Illustrative deterministic risk analysis, snapshot November 15"
        >
          <div className="scene-topline">
            <span className="scene-breadcrumb">
              <GitBranchIcon size={17} aria-hidden="true" /> Onboarding launch{" "}
              <CaretRightIcon size={14} aria-hidden="true" /> Dependencies
            </span>
            <span className="scene-disclosure">Sample snapshot · Nov 15</span>
          </div>
          <ol
            className="dependency-path"
            aria-label="Directed prerequisite to dependent path"
          >
            {dependencyPath.map((task, index) => (
              <li
                key={task.title}
                className={task.source ? "dependency-source" : undefined}
              >
                <div className="dependency-node">
                  <span className="node-id">
                    ONB-0{index + 1}
                    {task.source ? (
                      <WarningCircleIcon size={18} aria-hidden="true" />
                    ) : (
                      <CircleIcon size={16} aria-hidden="true" />
                    )}
                  </span>
                  <h3>{task.title}</h3>
                  <p>{task.state}</p>
                  <span className="node-detail">{task.detail}</span>
                </div>
                {index < dependencyPath.length - 1 && (
                  <span className="dependency-edge" aria-hidden="true">
                    <ArrowRightIcon className="edge-right" size={19} />
                    <ArrowDownIcon className="edge-down" size={19} />
                  </span>
                )}
              </li>
            ))}
          </ol>
          <div className="risk-inspection">
            <div>
              <span className="scene-label">Source of risk</span>
              <h4>
                <WarningCircleIcon size={19} aria-hidden="true" /> Backend API
                is overdue
              </h4>
              <p>Due Nov 14. Still in progress on Nov 15.</p>
            </div>
            <div>
              <span className="scene-label">Affected work</span>
              <p>
                Frontend Integration is waiting on the API. QA and Launch follow
                downstream.
              </p>
            </div>
          </div>
        </div>
        <div className="risk-principle">
          <span className="principle-rule" aria-hidden="true" />
          <p>
            Computed from task status, due dates and dependency edges. AI can
            explain the evidence; the graph establishes it.
          </p>
        </div>
      </div>
    </section>
  );
}

export function Knowledge() {
  return (
    <section
      className="knowledge-story"
      id="knowledge"
      aria-labelledby="knowledge-heading"
      tabIndex={-1}
    >
      <div className="landing-container">
        <div className="knowledge-lead">
          <h2 id="knowledge-heading">
            An answer with
            <br />a source you can open.
          </h2>
          <p>
            Ask your workspace’s documents. Get the relevant words, with a
            citation back to the passage behind them.
          </p>
        </div>
        <div
          className="knowledge-spread"
          aria-label="Illustrative document question, quoted answer and source"
        >
          <div className="answer-pane">
            <div className="knowledge-context">
              <span>Workspace knowledge</span>
              <span>Illustrative Q&amp;A</span>
            </div>
            <div className="retrieval-query">
              <span className="scene-label">Your question</span>
              <h3>When is onboarding ready to launch?</h3>
            </div>
            <div className="quoted-answer">
              <span className="scene-label">From your documents</span>
              <blockquote>{knowledgeExcerpt}</blockquote>
              <a className="evidence-citation" href="#sample-source">
                <FileTextIcon size={18} aria-hidden="true" />
                <span>Launch brief · Release criteria</span>
                <ArrowDownIcon size={17} aria-hidden="true" />
              </a>
            </div>
            <p className="answer-note">
              When the documents have no evidence, the answer says so.
            </p>
          </div>
          <article
            className="retrieved-source"
            id="sample-source"
            tabIndex={-1}
            aria-labelledby="source-heading"
          >
            <div className="source-topline">
              <FileTextIcon size={18} aria-hidden="true" />
              <span>Source document</span>
              <span>01</span>
            </div>
            <div className="source-page">
              <span className="scene-label">Onboarding launch</span>
              <h3 id="source-heading">Launch brief</h3>
              <p className="source-intro">
                Help a new team get from sign-in to their first shared project.
              </p>
              <h4>Release criteria</h4>
              <p>
                <mark>{knowledgeExcerpt}</mark>
              </p>
              <div className="source-section">
                <h4>Implementation order</h4>
                <p>Backend API → Frontend Integration → QA → Launch.</p>
              </div>
            </div>
            <div className="source-bottom">
              <CircleHalfIcon size={15} aria-hidden="true" />
              <span>Exact passage · attributed to its source</span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

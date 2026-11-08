import {
  ArrowRightIcon,
  ArrowDownIcon,
  CheckIcon,
  LockSimpleIcon,
  WarningCircleIcon,
  CircleIcon,
  FileTextIcon,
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
      <div className="landing-container planning-layout">
        <div className="planning-editorial">
          <h2 id="planning-heading">
            AI makes the plan.
            <br />
            You make the call.
          </h2>
          <p>
            Start with a brief. Review the proposed tasks and dependencies.
            Nothing becomes work without your approval.
          </p>
          <ol className="review-sequence" aria-label="Planning workflow">
            <li>
              <span>Brief</span>
              <ArrowRightIcon size={16} aria-hidden="true" />
            </li>
            <li>
              <span>Proposal</span>
              <ArrowRightIcon size={16} aria-hidden="true" />
            </li>
            <li className="human-step">
              <LockSimpleIcon size={15} aria-hidden="true" />
              <span>Human review</span>
            </li>
          </ol>
          <p className="decision-principle">
            A proposal is a starting point, not a decision.
          </p>
        </div>
        <div
          className="review-scene"
          aria-label="Illustrative AI planning proposal awaiting human review"
        >
          <div className="brief-excerpt">
            <span>Project brief</span>
            <p>
              “Plan an onboarding launch with an authentication API, frontend
              integration, QA, and a release.”
            </p>
          </div>
          <div className="proposal-sheet">
            <div className="proposal-heading">
              <h3>Proposed plan</h3>
              <span>Pending review</span>
            </div>
            <ol className="proposal-items">
              {previewTasks.map((task, index) => (
                <li key={task.id}>
                  <span className="proposal-order">{index + 1}</span>
                  <div>
                    <strong>{task.title}</strong>
                    <p>
                      {index === 0
                        ? "First prerequisite"
                        : `Depends on ${previewTasks[index - 1]?.title}`}
                    </p>
                  </div>
                  <CircleIcon size={16} aria-hidden="true" />
                </li>
              ))}
            </ol>
            <div className="approval-boundary">
              <LockSimpleIcon size={19} aria-hidden="true" />
              <p>No tasks created until an owner or admin approves.</p>
            </div>
          </div>
          <div className="after-review">
            <CheckIcon size={17} aria-hidden="true" />
            <p>After approval, the plan becomes tasks and dependencies.</p>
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
          <h2 id="risks-heading">Understand what a delay changes.</h2>
          <p>
            A missed prerequisite has a path through the project.
            <br className="desktop-break" /> See the affected work, all the way
            to launch.
          </p>
        </div>
        <figure
          className="dependency-map"
          aria-label="Example directed dependency path from Backend API to Frontend Integration to QA to Launch"
        >
          <ol className="dependency-path">
            {dependencyPath.map((task, index) => (
              <li
                className={task.source ? "dependency-source" : undefined}
                key={task.title}
              >
                <div className="dependency-point" aria-hidden="true">
                  {task.source ? (
                    <WarningCircleIcon size={26} />
                  ) : (
                    <CircleIcon size={17} />
                  )}
                </div>
                <div className="dependency-node-copy">
                  <h3>{task.title}</h3>
                  <p>{task.state}</p>
                  <span>{task.detail}</span>
                </div>
                {index < dependencyPath.length - 1 && (
                  <span className="dependency-edge" aria-hidden="true">
                    <ArrowRightIcon className="edge-right" size={18} />
                    <ArrowDownIcon className="edge-down" size={18} />
                  </span>
                )}
              </li>
            ))}
          </ol>
          <figcaption>
            <div>
              <span className="impact-source">Backend API is overdue</span>
              <p>
                Frontend Integration is waiting. QA and Launch share the same
                dependency path.
              </p>
            </div>
            <span className="risk-method">
              Computed from task status,
              <br />
              due dates, and dependency edges.
            </span>
          </figcaption>
        </figure>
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
      <div className="landing-container knowledge-layout">
        <div className="knowledge-editorial">
          <h2 id="knowledge-heading">Know where the answer comes from.</h2>
          <p>
            Find the relevant passage in your workspace’s documents. Every
            answer points back to the words behind it.
          </p>
          <a className="evidence-jump" href="#sample-source">
            Inspect the example source
            <ArrowRightIcon size={17} aria-hidden="true" />
          </a>
        </div>
        <div
          className="knowledge-workspace"
          aria-label="Illustrative workspace question, answer and source evidence"
        >
          <div className="knowledge-context">
            <span>Product team / Knowledge</span>
            <span>Sample</span>
          </div>
          <div className="retrieval-query">
            <span>Question</span>
            <h3>When is onboarding ready to launch?</h3>
          </div>
          <div className="quoted-answer">
            <span>Answer from workspace documents</span>
            <blockquote>{knowledgeExcerpt}</blockquote>
            <a className="evidence-citation" href="#sample-source">
              <FileTextIcon size={17} aria-hidden="true" />
              <span>Launch brief · Release criteria</span>
              <ArrowDownIcon size={16} aria-hidden="true" />
            </a>
          </div>
          <article
            className="retrieved-source"
            id="sample-source"
            tabIndex={-1}
          >
            <div>
              <FileTextIcon size={18} aria-hidden="true" />
              <h4>Launch brief</h4>
              <span>Source 1</span>
            </div>
            <p className="source-location">
              Onboarding launch / Release criteria
            </p>
            <p>
              Onboarding is ready to launch once the{" "}
              <mark>
                authentication API, frontend integration, and end-to-end QA are
                complete.
              </mark>
            </p>
          </article>
          <p className="evidence-disclosure">
            Illustrative question and source quotation.
          </p>
        </div>
      </div>
    </section>
  );
}

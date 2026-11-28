import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  FileTextIcon,
  GitBranchIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { knowledgeExcerpt, previewTasks } from "./fixtures";

export function Planning() {
  return (
    <section
      className="mm-section mm-planning"
      id="how-it-works"
      aria-labelledby="planning-heading"
      tabIndex={-1}
    >
      <div className="mm-shell">
        <header className="mm-section-intro">
          <h2 id="planning-heading">Review the proposed work</h2>
          <p className="mm-lead">
            AI drafts tasks and dependencies from your brief.
          </p>
        </header>
        <ol
          className="mm-plan-steps"
          role="list"
          aria-label="Example planning workflow"
        >
          <li className="mm-plan-brief">
            <h3>Write a brief</h3>
            <blockquote>
              Plan an onboarding launch with an authentication API, frontend
              integration, QA, and a release.
            </blockquote>
          </li>
          <li className="mm-plan-proposal">
            <h3>Review the proposal</h3>
            <ol
              className="mm-proposal-list"
              role="list"
              aria-label="Proposed tasks and prerequisites"
            >
              {previewTasks.map((task, index) => {
                const prerequisite = previewTasks[index - 1];
                return (
                  <li key={task.id}>
                    <strong>{task.title}</strong>
                    <span>
                      {prerequisite
                        ? `After ${prerequisite.title}`
                        : "No prerequisite"}
                    </span>
                  </li>
                );
              })}
            </ol>
          </li>
          <li className="mm-plan-decision">
            <h3>Approve or reject</h3>
            <p className="mm-pending">Pending owner or admin review</p>
            <dl>
              <div>
                <dt>
                  <CheckIcon aria-hidden="true" /> Approve
                </dt>
                <dd>Creates the tasks and dependencies.</dd>
              </div>
              <div>
                <dt>
                  <XIcon aria-hidden="true" /> Reject
                </dt>
                <dd>Closes it without creating tasks.</dd>
              </div>
            </dl>
          </li>
        </ol>
        <div className="mm-plan-foot">
          <p>No tasks created until an owner or admin approves.</p>
          <a className="mm-start-plan" href="/signup">
            Start your first plan <ArrowRightIcon aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

export function Dependencies() {
  return (
    <section
      className="mm-section mm-risks"
      id="features"
      aria-labelledby="risks-heading"
      tabIndex={-1}
    >
      <div className="mm-shell">
        <header className="mm-section-intro">
          <h2 id="risks-heading">Follow a delayed prerequisite</h2>
          <p className="mm-lead">
            Trace the work affected by an overdue task, one dependency at a
            time.
          </p>
        </header>
        <figure className="mm-risk-display" aria-labelledby="risk-path-heading">
          <figcaption id="risk-path-heading">
            Onboarding launch dependency path
          </figcaption>
          <ol className="mm-dependency-path" role="list">
            {previewTasks.map((task, index) => (
              <li
                className={
                  task.riskState === "Overdue" ? "mm-risk-origin" : undefined
                }
                key={task.title}
              >
                <div className="mm-path-rail" aria-hidden="true">
                  <span />
                  {index < previewTasks.length - 1 && (
                    <>
                      <ArrowRightIcon className="mm-arrow-horizontal" />
                      <ArrowDownIcon className="mm-arrow-vertical" />
                    </>
                  )}
                </div>
                <div className="mm-path-label">
                  <code>{task.id}</code>
                  <h3>{task.title}</h3>
                  <p>{task.riskState}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mm-risk-evidence">
            <h3>
              <WarningCircleIcon aria-hidden="true" /> Risk evidence
            </h3>
            <p>
              Backend API was due Nov 14 and was still in progress on Nov 15.
              Frontend Integration depends on it directly, so QA and Launch are
              affected further down the path.
            </p>
          </div>
        </figure>
      </div>
    </section>
  );
}

export function Knowledge() {
  return (
    <section
      className="mm-section mm-knowledge"
      id="knowledge"
      aria-labelledby="knowledge-heading"
      tabIndex={-1}
    >
      <div className="mm-shell mm-knowledge-stage">
        <header className="mm-knowledge-intro">
          <h2 id="knowledge-heading">Ask the document</h2>
          <p className="mm-lead">
            Find the passage behind an answer in documents you can access.
          </p>
        </header>
        <div className="mm-answer-panel">
          <h3>When is onboarding ready to launch?</h3>
          <div className="mm-answer-quotation">
            <blockquote>{knowledgeExcerpt}</blockquote>
            <a className="mm-citation" href="#sample-source">
              <span aria-hidden="true">[1]</span> Launch brief · Release
              criteria
              <ArrowUpRightIcon aria-hidden="true" />
            </a>
          </div>
        </div>
        <article className="mm-source-window" aria-labelledby="source-heading">
          <header>
            <FileTextIcon aria-hidden="true" />
            <h3 id="source-heading">Launch brief</h3>
          </header>
          <p>Help a new team get from sign-in to their first shared project.</p>
          <div className="mm-source-passage" id="sample-source" tabIndex={-1}>
            <h4>
              Release criteria <span aria-hidden="true">[1]</span>
            </h4>
            <p>
              <mark>{knowledgeExcerpt}</mark>
            </p>
          </div>
          <div className="mm-source-order">
            <h4>Implementation order</h4>
            <p>Backend API → Frontend Integration → QA → Launch.</p>
          </div>
        </article>
      </div>
    </section>
  );
}

export function TeamExecution() {
  const [backend, frontend] = previewTasks;
  return (
    <section
      className="mm-section mm-team"
      id="team-work"
      aria-labelledby="team-heading"
      tabIndex={-1}
    >
      <div className="mm-shell mm-team-layout">
        <header className="mm-section-intro">
          <h2 id="team-heading">Keep the discussion with the task</h2>
          <p className="mm-lead">
            Record decisions on the task and see who owns the next step.
          </p>
        </header>
        <article
          className="mm-discussion-window"
          aria-labelledby="discussion-heading"
        >
          <div className="mm-task-context">
            <code>{backend.id}</code>
            <h3 id="discussion-heading">{backend.title}</h3>
            <p>
              <b>{backend.assignee}</b> · {backend.status}
            </p>
            <p className="mm-overdue">Due {backend.date} · Overdue</p>
            <a className="mm-discussion-next" href="#features">
              <GitBranchIcon aria-hidden="true" />
              <span>
                Unblocks <strong>{frontend.title}</strong>
              </span>
              <ArrowUpRightIcon aria-hidden="true" />
            </a>
          </div>
          <div className="mm-thread">
            <h4>Discussion</h4>
            <ol role="list">
              <li>
                <span className="mm-avatar" aria-hidden="true">
                  {backend.assignee}
                </span>
                <div>
                  <p className="mm-comment-author">
                    <strong>{backend.assignee}</strong>
                    <span>Task owner</span>
                  </p>
                  <p>
                    Session validation is in progress. I’ll post here when the
                    API is ready for integration.
                  </p>
                </div>
              </li>
              <li>
                <span className="mm-avatar" aria-hidden="true">
                  {frontend.assignee}
                </span>
                <div>
                  <p className="mm-comment-author">
                    <strong>{frontend.assignee}</strong>
                    <span>Frontend Integration owner</span>
                  </p>
                  <p>
                    The sign-in screens are ready. Please post the API update
                    here so I can start integration.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </article>
      </div>
      <div className="mm-container">
        <div className="mm-ending">
          <h3>Start with your own brief</h3>
          <div>
            <a className="mm-primary-link" href="/signup">
              Start a workspace <ArrowRightIcon aria-hidden="true" />
            </a>
            <a className="mm-secondary-link" href="/login">
              Log in <ArrowUpRightIcon aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

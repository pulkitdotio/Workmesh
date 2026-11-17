import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  CircleIcon,
  FileTextIcon,
  GitBranchIcon,
  LockSimpleIcon,
  ShieldCheckIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import { dependencyPath, knowledgeExcerpt, previewTasks } from "./fixtures";

export function Planning() {
  return (
    <section
      className="mm-section mm-planning"
      id="how-it-works"
      aria-labelledby="planning-heading"
      tabIndex={-1}
    >
      <div className="mm-container mm-planning-layout">
        <div className="mm-planning-editorial">
          <h2 id="planning-heading">Review the proposed work</h2>
          <ol className="mm-plan-steps" aria-label="Planning workflow">
            <li>
              <span>1</span> Write a brief
            </li>
            <li>
              <span>2</span> Review the proposal
            </li>
            <li>
              <span>3</span> Approve or reject
            </li>
          </ol>
          <a className="mm-text-link" href="/signup">
            Start your first plan <ArrowRightIcon aria-hidden="true" />
          </a>
        </div>
        <figure
          className="mm-plan-window mm-ui"
          aria-label="Synthetic Plan Studio proposal awaiting an authorized human decision"
        >
          <div className="mm-window-bar">
            <span>Plan Studio / Onboarding launch</span>
            <span className="mm-pending">
              <CircleIcon aria-hidden="true" /> Pending review
            </span>
          </div>
          <div className="mm-brief">
            <span className="mm-meta">Your brief</span>
            <blockquote>
              Plan an onboarding launch with an authentication API, frontend
              integration, QA, and a release.
            </blockquote>
          </div>
          <div className="mm-plan-proposal">
            <div className="mm-proposal-title">
              <h3>Proposed tasks</h3>
              <span className="mm-meta">4 tasks · 3 dependencies</span>
            </div>
            <div className="mm-proposal-table-head" aria-hidden="true">
              <span>Task</span>
              <span>Prerequisite</span>
            </div>
            <ol className="mm-proposal-list">
              {previewTasks.map((task, i) => (
                <li key={task.id}>
                  <div>
                    <span className="mm-proposal-index">{i + 1}</span>
                    <strong>{task.title}</strong>
                    <span className="mm-task-priority">{task.priority}</span>
                  </div>
                  <span className="mm-prerequisite">
                    {i === 0 ? (
                      <>
                        <CheckCircleIcon aria-hidden="true" /> Ready to start
                      </>
                    ) : (
                      <>
                        <GitBranchIcon aria-hidden="true" />{" "}
                        {previewTasks[i - 1]?.title}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <figcaption className="mm-approval-lock">
            <LockSimpleIcon aria-hidden="true" />
            <span>No tasks created until an owner or admin approves.</span>
          </figcaption>
        </figure>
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
      <div className="mm-container">
        <h2 id="risks-heading">Follow a delayed prerequisite</h2>
        <div
          className="mm-risk-display mm-ui"
          role="group"
          aria-label="Synthetic dependency graph and its risk evidence"
        >
          <div className="mm-window-bar mm-risk-toolbar">
            <span>
              <GitBranchIcon aria-hidden="true" /> Onboarding launch /
              Dependencies
            </span>
            <span className="mm-meta">4 tasks · 3 edges</span>
          </div>
          <div className="mm-risk-panes">
            <div className="mm-graph-window">
              <div className="mm-pane-title">
                <h3>The path to launch</h3>
                <span className="mm-meta">
                  Prerequisite <ArrowRightIcon aria-hidden="true" /> Dependent
                </span>
              </div>
              <ol
                className="mm-dependency-path"
                aria-label="Directed prerequisite to dependent path"
              >
                {dependencyPath.map((task, i) => (
                  <li
                    key={task.title}
                    className={task.source ? "mm-risk-origin" : undefined}
                  >
                    <div className="mm-graph-node">
                      <span className="mm-node-id">
                        ONB-0{i + 1}
                        {task.source ? (
                          <WarningCircleIcon aria-hidden="true" />
                        ) : (
                          <CircleIcon aria-hidden="true" />
                        )}
                      </span>
                      <h4>{task.title}</h4>
                      <p>{task.state}</p>
                      <span className="mm-node-detail">{task.detail}</span>
                    </div>
                    {i < dependencyPath.length - 1 && (
                      <span className="mm-graph-edge" aria-hidden="true">
                        <ArrowRightIcon className="mm-arrow-horizontal" />
                        <ArrowDownIcon className="mm-arrow-vertical" />
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
            <aside
              className="mm-risk-inspector"
              aria-labelledby="risk-inspector-heading"
            >
              <div className="mm-pane-title">
                <h3 id="risk-inspector-heading">Risk evidence</h3>
              </div>
              <div className="mm-risk-details">
                <span className="mm-meta">Source task · ONB-01</span>
                <strong>Backend API is overdue</strong>
                <p>Due Nov 14. Still in progress at the Nov 15 snapshot.</p>
                <div className="mm-affected">
                  <h4>Affected work</h4>
                  {dependencyPath.slice(1).map((task, i) => (
                    <div key={task.title}>
                      <span>{i + 1}</span>
                      <p>
                        <b>{task.title}</b>
                        <small>{task.detail}</small>
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mm-evidence-footer">
                  <CheckCircleIcon aria-hidden="true" /> Computed from task
                  dependencies
                </p>
              </div>
            </aside>
          </div>
        </div>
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
      <div className="mm-container">
        <h2 id="knowledge-heading">Ask the document</h2>
        <div
          className="mm-knowledge-stage mm-ui"
          role="group"
          aria-label="Synthetic question, grounded answer and exact source passage"
        >
          <div className="mm-window-bar mm-knowledge-toolbar">
            <span>
              <FileTextIcon aria-hidden="true" /> Knowledge / Launch brief
            </span>
            <span className="mm-meta">Document and answer</span>
          </div>
          <div className="mm-knowledge-panes">
            <div className="mm-answer-panel">
              <div className="mm-answer-content">
                <span className="mm-meta">Question</span>
                <h3>When is onboarding ready to launch?</h3>
                <div className="mm-answer-quotation">
                  <span className="mm-meta">Answer from this source</span>
                  <blockquote>{knowledgeExcerpt}</blockquote>
                  <a className="mm-citation" href="#sample-source">
                    <span>[1]</span>
                    <span>Launch brief · Release criteria</span>
                    <ArrowUpRightIcon aria-hidden="true" />
                  </a>
                </div>
              </div>
              <p className="mm-answer-bottom">
                <ShieldCheckIcon aria-hidden="true" /> Authorized workspace
                sources
              </p>
            </div>
            <article
              className="mm-source-window"
              id="sample-source"
              tabIndex={-1}
              aria-labelledby="source-heading"
            >
              <div className="mm-source-page">
                <h3 id="source-heading">Launch brief</h3>
                <p className="mm-source-intro">
                  Help a new team get from sign-in to their first shared
                  project.
                </p>
                <h4>
                  Release criteria <span className="mm-source-ref">[1]</span>
                </h4>
                <p>
                  <mark>{knowledgeExcerpt}</mark>
                </p>
                <h4>Implementation order</h4>
                <p>Backend API → Frontend Integration → QA → Launch.</p>
              </div>
              <p className="mm-source-bottom">
                Plain text · Markdown · Manual indexing
              </p>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}

export function TeamExecution() {
  return (
    <section
      className="mm-section mm-team"
      id="team-work"
      aria-labelledby="team-heading"
      tabIndex={-1}
    >
      <div className="mm-container">
        <div className="mm-team-layout">
          <div className="mm-team-editorial">
            <h2 id="team-heading">Keep the discussion with the task</h2>
            <dl className="mm-team-facts">
              <div>
                <dt>Assigned</dt>
                <dd>Assign work to a teammate</dd>
              </div>
              <div>
                <dt>Connected</dt>
                <dd>Prerequisites show what follows</dd>
              </div>
              <div>
                <dt>Recorded</dt>
                <dd>Changes have an audit history</dd>
              </div>
            </dl>
          </div>
          <article
            className="mm-discussion-window mm-ui"
            aria-labelledby="discussion-heading"
          >
            <div className="mm-window-bar">
              <span>ONB-01</span>
              <span className="mm-meta">In progress</span>
            </div>
            <div className="mm-discussion-body">
              <h3 id="discussion-heading">Backend API</h3>
              <div className="mm-discussion-properties">
                <span>
                  Owner <b className="mm-avatar">RK</b>
                </span>
                <span>
                  Due <b className="mm-warning">Nov 14 · Overdue</b>
                </span>
              </div>
              <div className="mm-comment">
                <span className="mm-avatar">RK</span>
                <div>
                  <span className="mm-comment-author">
                    RK <small>Task owner</small>
                  </span>
                  <blockquote>
                    Session validation is in progress. Frontend integration
                    follows once the API is ready.
                  </blockquote>
                </div>
              </div>
              <a className="mm-discussion-next" href="#features">
                <GitBranchIcon aria-hidden="true" />
                <span>
                  Unblocks <strong>Frontend Integration</strong>
                </span>
                <ArrowUpRightIcon aria-hidden="true" />
              </a>
            </div>
          </article>
        </div>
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

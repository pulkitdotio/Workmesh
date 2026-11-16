import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  CircleIcon,
  FileTextIcon,
  GitBranchIcon,
  ListChecksIcon,
  LockSimpleIcon,
  QuotesIcon,
  ShieldCheckIcon,
  UsersIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import { dependencyPath, knowledgeExcerpt, previewTasks } from "./fixtures";
import { DemoStamp, ProjectWindow } from "./product-scenes";

export function Planning() {
  return (
    <section
      className="mm-section mm-planning"
      id="how-it-works"
      aria-labelledby="planning-heading"
      tabIndex={-1}
    >
      <div className="mm-plan-stage">
        <div className="mm-plan-intro">
          <h2 id="planning-heading">
            AI drafts the plan.
            <br />
            <span>Your team decides.</span>
          </h2>
          <p>
            Start with a brief. Review the proposed tasks and dependencies.
            <br className="mm-desktop-break" /> Nothing becomes work until you
            approve it.
          </p>
        </div>
        <figure
          className="mm-plan-window mm-ui"
          aria-label="Synthetic Plan Studio proposal awaiting an authorized human decision"
        >
          <div className="mm-window-bar">
            <span>
              <ListChecksIcon aria-hidden="true" /> AI Plan Studio
            </span>
            <span className="mm-pending">
              <CircleIcon aria-hidden="true" /> Pending review
            </span>
          </div>
          <div className="mm-plan-body">
            <div className="mm-brief">
              <span className="mm-meta">Your brief</span>
              <h3>Onboarding launch</h3>
              <p>
                “Plan an onboarding launch with an authentication API, frontend
                integration, QA, and a release.”
              </p>
              <div className="mm-brief-foot">
                <FileTextIcon aria-hidden="true" />
                <span>
                  One brief.
                  <br />A connected starting point.
                </span>
              </div>
            </div>
            <div className="mm-plan-proposal">
              <div className="mm-proposal-title">
                <h3>Review proposed work</h3>
                <span>4 tasks · 3 dependencies</span>
              </div>
              <div className="mm-proposal-table-head" aria-hidden="true">
                <span>Proposed task</span>
                <span>Depends on</span>
              </div>
              <ol className="mm-proposal-list">
                {previewTasks.map((task, i) => (
                  <li key={task.id}>
                    <div>
                      <span className="mm-proposal-index">
                        {String(i + 1).padStart(2, "0")}
                      </span>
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
              <div className="mm-approval-lock">
                <LockSimpleIcon aria-hidden="true" />
                <span>No tasks created until an owner or admin approves.</span>
              </div>
            </div>
          </div>
          <figcaption>
            <DemoStamp proposal />
          </figcaption>
        </figure>
        <ol className="mm-plan-steps" aria-label="Planning workflow">
          <li>
            <span>01</span> Write a brief
          </li>
          <li>
            <ArrowRightIcon aria-hidden="true" />
            <span>02</span> Review the proposal
          </li>
          <li>
            <ArrowRightIcon aria-hidden="true" />
            <span>03</span> Approve or reject
          </li>
        </ol>
      </div>
      <div className="mm-container mm-plan-principle">
        <LockSimpleIcon aria-hidden="true" />
        <p>
          AI proposes the structure. An authorized person makes the call.
          Approved work is applied together, with a record of the decision.
        </p>
        <a className="mm-text-link" href="/signup">
          Start your first plan <ArrowRightIcon aria-hidden="true" />
        </a>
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
        <div className="mm-section-head">
          <h2 id="risks-heading">
            See how one task
            <br />
            <span>can hold up the rest.</span>
          </h2>
          <p>
            A late prerequisite reaches beyond its own due date. Trace the path
            from the delayed task to the work that depends on it.
          </p>
        </div>
        <figure
          className="mm-risk-display"
          aria-label="Synthetic dependency path from an overdue Backend API through Frontend Integration and QA to Launch"
        >
          <div className="mm-graph-window mm-ui">
            <div className="mm-window-bar">
              <span>
                <GitBranchIcon aria-hidden="true" /> Onboarding launch /
                Dependencies
              </span>
              <span>4 tasks · 3 edges</span>
            </div>
            <div className="mm-graph-title">
              <strong>The path to launch</strong>
              <span>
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
                    <h3>{task.title}</h3>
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
            <div className="mm-graph-legend">
              <span className="mm-warning">
                <WarningCircleIcon aria-hidden="true" /> Overdue prerequisite
              </span>
              <span>
                <GitBranchIcon aria-hidden="true" /> Connected downstream work
              </span>
            </div>
          </div>
          <div className="mm-risk-inspector mm-ui">
            <div className="mm-window-bar">
              <span>
                <WarningCircleIcon aria-hidden="true" /> Risk evidence
              </span>
            </div>
            <span className="mm-meta">Source task · ONB-01</span>
            <strong>
              Backend API
              <br />
              is overdue.
            </strong>
            <p>Due Nov 14. Still in progress at the Nov 15 snapshot.</p>
            <div className="mm-affected">
              <span className="mm-meta">Affected work</span>
              <div>
                <span>01</span>
                <p>
                  <b>Frontend Integration</b>
                  <small>Direct dependency</small>
                </p>
              </div>
              <div>
                <span>02</span>
                <p>
                  <b>QA</b>
                  <small>Through frontend integration</small>
                </p>
              </div>
              <div>
                <span>03</span>
                <p>
                  <b>Launch</b>
                  <small>Through QA</small>
                </p>
              </div>
            </div>
            <div className="mm-evidence-footer">
              <CheckCircleIcon aria-hidden="true" /> Computed from the task
              graph
            </div>
          </div>
          <figcaption>
            <DemoStamp />
          </figcaption>
        </figure>
        <div className="mm-risk-explainer">
          <GitBranchIcon aria-hidden="true" />
          <p>
            Task status. Due dates. Explicit dependencies.
            <br />
            <span>
              The graph establishes the risk. AI can explain the evidence.
            </span>
          </p>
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
        <div className="mm-section-head">
          <h2 id="knowledge-heading">
            Answers grounded
            <br />
            <span>in your team’s documents.</span>
          </h2>
          <p>
            Your workspace documents hold the context. Find the relevant passage
            and get an answer you can trace back to the words behind it.
          </p>
        </div>
        <div className="mm-knowledge-stage">
          <figure
            className="mm-answer-panel mm-ui"
            aria-label="Synthetic document-grounded answer with a working source citation"
          >
            <div className="mm-window-bar">
              <span>
                <QuotesIcon aria-hidden="true" /> Workspace answer
              </span>
              <span>Synthetic demo</span>
            </div>
            <div className="mm-answer-content">
              <span className="mm-meta">Your question</span>
              <h3>
                When is onboarding
                <br />
                ready to launch?
              </h3>
              <div className="mm-answer-quotation">
                <span className="mm-meta">From your documents</span>
                <blockquote>{knowledgeExcerpt}</blockquote>
                <a className="mm-citation" href="#sample-source">
                  <span>[1]</span>
                  <FileTextIcon aria-hidden="true" />
                  <span>Launch brief · Release criteria</span>
                  <ArrowUpRightIcon aria-hidden="true" />
                </a>
              </div>
              <p className="mm-answer-note">
                An exact passage, attributed to its source. If there is no
                evidence, the answer says so.
              </p>
            </div>
            <figcaption className="mm-answer-bottom">
              <ShieldCheckIcon aria-hidden="true" /> Only your authorized
              workspace documents
            </figcaption>
          </figure>
          <article
            className="mm-source-window mm-ui"
            id="sample-source"
            tabIndex={-1}
            aria-labelledby="source-heading"
          >
            <div className="mm-window-bar">
              <span>
                <FileTextIcon aria-hidden="true" /> Knowledge / Launch brief
              </span>
              <span>Source document</span>
            </div>
            <div className="mm-source-page">
              <span className="mm-meta">
                Onboarding launch · Synthetic document
              </span>
              <h3 id="source-heading">Launch brief</h3>
              <p className="mm-source-intro">
                Help a new team get from sign-in to their first shared project.
              </p>
              <h4>Release criteria</h4>
              <p>
                <mark>{knowledgeExcerpt}</mark>
              </p>
              <h4>Implementation order</h4>
              <p>Backend API → Frontend Integration → QA → Launch.</p>
              <div className="mm-source-checklist">
                <span>
                  <CheckCircleIcon aria-hidden="true" /> Authentication and
                  sessions
                </span>
                <span>
                  <CheckCircleIcon aria-hidden="true" /> Frontend integration
                </span>
                <span>
                  <CheckCircleIcon aria-hidden="true" /> End-to-end QA before
                  release
                </span>
              </div>
            </div>
            <div className="mm-source-bottom">
              <FileTextIcon aria-hidden="true" /> Plain text and Markdown
              documents <span>[1]</span>
            </div>
          </article>
        </div>
        <div className="mm-proof-row">
          <div>
            <FileTextIcon aria-hidden="true" />
            <h3>Your documents</h3>
            <p>Write and maintain the context your team actually uses.</p>
          </div>
          <div>
            <ListChecksIcon aria-hidden="true" />
            <h3>Explicit indexing</h3>
            <p>Choose when a document is indexed for semantic search.</p>
          </div>
          <div>
            <QuotesIcon aria-hidden="true" />
            <h3>Traceable answers</h3>
            <p>Follow the citation to the passage that supports the answer.</p>
          </div>
          <div>
            <ShieldCheckIcon aria-hidden="true" />
            <h3>Workspace boundaries</h3>
            <p>Search stays within documents you are authorized to read.</p>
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
        <div className="mm-section-head">
          <h2 id="team-heading">
            Keep your team
            <br />
            <span>on the same project.</span>
          </h2>
          <p>
            Work together in the same project. Give each task an owner, keep the
            discussion close, and see what needs to happen next.
          </p>
        </div>
        <figure
          className="mm-workspace-stage"
          aria-label="Synthetic AI Work OS project with tasks, owners, due dates and selected task discussion"
        >
          <DemoStamp />
          <ProjectWindow />
        </figure>
        <div className="mm-team-notes">
          <div>
            <UsersIcon aria-hidden="true" />
            <h3>Everyone has the context</h3>
            <p>Projects, tasks and documents in one team workspace.</p>
          </div>
          <div>
            <GitBranchIcon aria-hidden="true" />
            <h3>The next step is connected</h3>
            <p>Dependencies make the order of work explicit.</p>
          </div>
          <div>
            <LockSimpleIcon aria-hidden="true" />
            <h3>Changes have an owner</h3>
            <p>Roles govern actions. Audit history records decisions.</p>
          </div>
        </div>
        <div className="mm-ending">
          <a className="mm-primary-link" href="/signup">
            Start a workspace <ArrowRightIcon aria-hidden="true" />
          </a>
          <a className="mm-secondary-link" href="/login">
            Log in <ArrowUpRightIcon aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

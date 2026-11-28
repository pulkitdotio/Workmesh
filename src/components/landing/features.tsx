import { proposalSource } from "./fixtures";
import { ChatCircleTextIcon, GitBranchIcon } from "@phosphor-icons/react/ssr";

function DependencyPath() {
  return (
    <article className="wm-panel wm-path" aria-labelledby="path-title">
      <h3 className="wm-reveal" id="path-title">
        Dependency path
      </h3>
      <p>
        When a prerequisite runs late, trace the tasks waiting on it. See which
        depend on it directly and which are affected further downstream.
      </p>
      <div className="wm-path-art">
        <svg viewBox="0 0 300 270" aria-hidden="true">
          <g className="wm-ring-tracer" fill="none" stroke="#676361">
            <circle cx="150" cy="135" r="117" strokeDasharray="167 33 56 122" />
            <circle cx="33" cy="135" r="4" fill="#d1caca" />
            <circle cx="267" cy="135" r="4" fill="#d1caca" />
          </g>
          <g fill="none" transform="rotate(-90 150 135)">
            {[100, 89, 78].map((r) => (
              <circle
                key={r}
                cx="150"
                cy="135"
                r={r}
                stroke="#383737"
                strokeWidth="1"
              />
            ))}
            {["#ff623d", "#ffbe43", "#a882ff", "#7254ff"].map((stroke, i) => (
              <circle
                key={stroke}
                cx="150"
                cy="135"
                r="89"
                pathLength="100"
                stroke={stroke}
                strokeWidth="10"
                strokeDasharray="22 78"
                strokeDashoffset={-25 * i}
              />
            ))}
          </g>
          <rect
            x="94"
            y="113"
            width="112"
            height="44"
            rx="22"
            fill="#212121"
            stroke="#404040"
          />
          <text
            x="150"
            y="135"
            dominantBaseline="central"
            textAnchor="middle"
            fill="#faf9f6"
            fontSize="18"
          >
            Task
          </text>
        </svg>
      </div>
    </article>
  );
}

function Discussion() {
  return (
    <article
      id="team-work"
      tabIndex={-1}
      className="wm-panel wm-discussion"
      aria-labelledby="discussion-title"
    >
      <h3 className="wm-reveal" id="discussion-title">
        Task discussion
      </h3>
      <p>
        Keep decisions, questions and handoff notes on the task so the next
        person can see why the work changed.
      </p>
      <dl className="wm-thread">
        <div>
          <dt>
            <ChatCircleTextIcon aria-hidden="true" />
            Discussion
          </dt>
          <dd>Questions and decisions</dd>
        </div>
        <div>
          <dt>
            <GitBranchIcon aria-hidden="true" />
            Handoff
          </dt>
          <dd>Context for the next task</dd>
        </div>
      </dl>
    </article>
  );
}

function Knowledge() {
  return (
    <article
      id="knowledge"
      tabIndex={-1}
      className="wm-panel wm-knowledge"
      aria-labelledby="knowledge-title"
    >
      <h3 className="wm-reveal" id="knowledge-title">
        Source passages
      </h3>
      <p>
        Ask a question across documents you can access. Follow the citation back
        to the words behind the answer.
      </p>
      <div className="wm-answer">
        <h4>Does drafting a plan change the project?</h4>
        <p>A draft stays a proposal until an owner or admin approves it.</p>
        <a href="#sample-source">
          Planning rules · Source passage <span aria-hidden="true">↗</span>
        </a>
      </div>
    </article>
  );
}

function History() {
  return (
    <article className="wm-panel wm-history" aria-labelledby="history-title">
      <h3 className="wm-reveal" id="history-title">
        Project history
      </h3>
      <p>
        See who reviewed a plan and what changed. Approval decisions and the
        work they create have an audit trail.
      </p>
      <div className="wm-log">
        <p>Recorded on approval</p>
        <ol>
          <li>Who made the decision</li>
          <li>Which proposal was approved</li>
          <li>Which tasks and links were created</li>
        </ol>
      </div>
    </article>
  );
}

export function Execution() {
  return (
    <section
      id="features"
      tabIndex={-1}
      className="wm-execution"
      aria-labelledby="execution-heading"
    >
      <header className="wm-execution-lead">
        <h2 className="wm-reveal" id="execution-heading">
          Execution
        </h2>
        <p>
          See what’s holding up a release and find the people and decisions
          behind the work.
        </p>
      </header>
      <div className="wm-capabilities">
        <DependencyPath />
        <Discussion />
        <Knowledge />
        <History />
      </div>
      <aside
        id="sample-source"
        tabIndex={-1}
        aria-labelledby="source-heading"
        className="wm-source"
      >
        <p>Workmesh API contract · Plan proposals</p>
        <h3 id="source-heading">Planning rules</h3>
        <blockquote>{proposalSource}</blockquote>
      </aside>
      <nav className="wm-invite" aria-label="Start using Workmesh">
        <a href="/signup">
          Start a workspace <span aria-hidden="true">↗</span>
        </a>
        <a href="/login">
          Log in <span aria-hidden="true">↗</span>
        </a>
      </nav>
    </section>
  );
}

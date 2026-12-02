import { proposalSource } from "./fixtures";
import {
  ArrowBendUpRightIcon,
  ChatTeardropDotsIcon,
  CheckSquareIcon,
  GitBranchIcon,
  LinkSimpleIcon,
  NotePencilIcon,
  PushPinIcon,
  QuotesIcon,
} from "@phosphor-icons/react/ssr";
import { ExecutionLead } from "./execution-lead";

const discussionRows = [
  [ChatTeardropDotsIcon, PushPinIcon, QuotesIcon, LinkSimpleIcon],
  [ArrowBendUpRightIcon, GitBranchIcon, NotePencilIcon, CheckSquareIcon],
] as const;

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
        <svg viewBox="0 -15 300 300" aria-hidden="true">
          <defs>
            <path id="wm-orbit-label" d="M 48 76 A 118 118 0 0 1 252 76" />
            <radialGradient id="wm-task-glint">
              <stop stopColor="#fffef8" />
              <stop offset=".18" stopColor="#fffef8" stopOpacity=".92" />
              <stop offset=".55" stopColor="#ede9df" stopOpacity=".44" />
              <stop offset="1" stopColor="#ede9df" stopOpacity="0" />
            </radialGradient>
            <mask id="wm-task-rim" maskUnits="userSpaceOnUse" x="88" y="107" width="124" height="56">
              <rect x="94" y="113" width="112" height="44" rx="22" fill="#111" stroke="#555" strokeWidth="4" />
              <rect x="94" y="113" width="112" height="44" rx="22" fill="none" stroke="white" strokeWidth="1.2" />
            </mask>
          </defs>
          {["Owner", "Deadline", "Status"].map((label, index) => (
            <g key={label} transform={`rotate(${index * 120} 150 135)`}>
              <text fill="#a29d9d" fontSize="16" textAnchor="middle">
                <textPath href="#wm-orbit-label" startOffset="50%">
                  {label}
                </textPath>
              </text>
              <path
                d="M 202 23 A 124 124 0 0 1 270 105"
                fill="none"
                stroke="#4a4747"
              />
              <circle cx="270" cy="105" r="3" fill="#151515" stroke="#777171" />
            </g>
          ))}
          <g fill="none" transform="rotate(-90 150 135)">
            {[81, 71, 62].map((r) => (
              <circle
                key={r}
                cx="150"
                cy="135"
                r={r}
                stroke="#383737"
                strokeWidth="1"
              />
            ))}
            <g className="wm-ring-tracer">
              {["#ff623d", "#ffbe43", "#885bff"].map((stroke, i) => (
                <circle
                  key={stroke}
                  cx="150"
                  cy="135"
                  r="82"
                  pathLength="100"
                  stroke={stroke}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray="31.4 68.6"
                  strokeDashoffset={(-100 / 3) * i}
                />
              ))}
            </g>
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
          <g mask="url(#wm-task-rim)">
            <ellipse
              className="wm-task-shine"
              opacity={0.46}
              rx="22"
              ry="18"
              fill="url(#wm-task-glint)"
            />
          </g>
          <text
            className="wm-ring-center"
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
        Keep questions and decisions on the task. Handoff notes give the next
        person the context behind the work.
      </p>
      <div className="wm-thread-tiles" data-motion-art aria-hidden="true">
        {discussionRows.map((row, i) => (
          <div className="wm-tile-row" key={i}>
            {row.map((Icon, j) => (
              <span className="wm-thread-tile" key={j}>
                <Icon weight="fill" />
                {(i + j) % 2 === 0 && (
                  <span className="wm-tile-ink">
                    <Icon weight="fill" />
                  </span>
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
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
      <div className="wm-answer" data-motion-art>
        <h4>Does drafting a plan change the project?</h4>
        <p>
          A draft stays a proposal{" "}
          <mark>until an owner or admin approves it.</mark>
        </p>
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
      <div className="wm-log" data-motion-art>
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
      <ExecutionLead />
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
        <div className="wm-closing">
          <blockquote>{proposalSource}</blockquote>
          <nav className="wm-invite" aria-label="Start using Workmesh">
            <a href="/signup">
              Start a workspace <span aria-hidden="true">↗</span>
            </a>
            <a href="/login">
              Log in <span aria-hidden="true">↗</span>
            </a>
          </nav>
        </div>
      </aside>
    </section>
  );
}

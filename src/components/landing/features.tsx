import {
  ArrowRightIcon,
  SparkleIcon,
  FileTextIcon,
  GitBranchIcon,
  CheckIcon,
  LockSimpleIcon,
  WarningCircleIcon,
  QuotesIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react/ssr";
import { knowledgeExcerpt } from "./fixtures";

export function Planning() {
  return (
    <section
      className="planning-section"
      id="how-it-works"
      aria-labelledby="planning-heading"
      tabIndex={-1}
    >
      <div className="container">
        <div className="section-intro">
          <div>
            <p className="eyebrow">AI planning, human judgment</p>
            <h2 id="planning-heading">
              A starting point.
              <br />
              <span>You make the call.</span>
            </h2>
          </div>
          <p>
            Turn a project brief into proposed tasks and dependencies. Review
            the plan before anything becomes work.
          </p>
        </div>
        <div className="planning-demo">
          <div className="brief-panel">
            <div className="panel-label">
              <FileTextIcon size={18} aria-hidden="true" />
              The brief<span>Sample</span>
            </div>
            <p className="brief-text">
              “Help us launch a new onboarding flow. We need an authentication
              API, frontend integration, QA, and a launch checklist.”
            </p>
            <div className="brief-note">
              <SparkleIcon size={15} aria-hidden="true" />A little context. A
              structured starting point.
            </div>
          </div>
          <div className="proposal-panel">
            <div className="panel-label">
              <SparkleIcon size={18} aria-hidden="true" />
              Proposed plan<span className="pending-label">Pending review</span>
            </div>
            <ol className="proposed-tasks">
              <li>
                <span>01</span>Build authentication API
                <small>High priority</small>
              </li>
              <li>
                <span>02</span>Connect frontend<small>Depends on 01</small>
              </li>
              <li>
                <span>03</span>Run end-to-end QA<small>Depends on 02</small>
              </li>
              <li>
                <span>04</span>Launch onboarding<small>Depends on 03</small>
              </li>
            </ol>
            <p className="approval-note">
              <LockSimpleIcon size={16} aria-hidden="true" />
              No tasks created until an owner or admin approves.
            </p>
          </div>
        </div>
        <ol className="planning-steps" aria-label="Planning workflow">
          <li>
            <span>01</span>Write a brief
          </li>
          <li>
            <span>02</span>Review the proposal
          </li>
          <li>
            <span>03</span>Approve the plan
          </li>
          <li>
            <CheckIcon size={16} aria-hidden="true" />
            Tasks are created
          </li>
        </ol>
      </div>
    </section>
  );
}

export function Dependencies() {
  return (
    <section
      className="risk-section"
      id="features"
      aria-labelledby="risks-heading"
      tabIndex={-1}
    >
      <div className="container risk-layout">
        <div className="risk-copy">
          <p className="eyebrow">Dependencies & risks</p>
          <h2 id="risks-heading">
            See the ripple.
            <br />
            <span>Before the deadline.</span>
          </h2>
          <p>
            One delayed task can hold up the next. Trace the path from a blocker
            to the work that depends on it.
          </p>
          <div className="risk-fact">
            <GitBranchIcon size={20} aria-hidden="true" />
            <span>
              Computed from task status, due dates, and actual dependencies.
            </span>
          </div>
        </div>
        <figure className="risk-demo">
          <div className="panel-label">
            <GitBranchIcon size={17} aria-hidden="true" />
            Dependency view<span>Sample</span>
          </div>
          <ol className="dependency-chain">
            <li className="risk-source">
              <span className="node-icon">
                <WarningCircleIcon size={19} aria-hidden="true" />
              </span>
              <div>
                <strong>Backend API</strong>
                <span>Overdue · prerequisite</span>
              </div>
              <span className="risk-tag">Source</span>
            </li>
            <li>
              <span className="node-icon">
                <LockSimpleIcon size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>Frontend Integration</strong>
                <span>Waiting on Backend API</span>
              </div>
            </li>
            <li>
              <span className="node-icon">
                <GitBranchIcon size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>QA</strong>
                <span>Downstream of the overdue task</span>
              </div>
            </li>
            <li>
              <span className="node-icon">
                <GitBranchIcon size={17} aria-hidden="true" />
              </span>
              <div>
                <strong>Launch</strong>
                <span>Downstream of the overdue task</span>
              </div>
            </li>
          </ol>
          <figcaption>
            <span className="risk-pulse" />
            Backend API affects 3 downstream tasks.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

export function Knowledge() {
  return (
    <section
      className="knowledge-section"
      id="knowledge"
      aria-labelledby="knowledge-heading"
      tabIndex={-1}
    >
      <div className="container">
        <div className="section-intro">
          <div>
            <p className="eyebrow">Workspace knowledge</p>
            <h2 id="knowledge-heading">
              An answer is better
              <br />
              <span>with a source.</span>
            </h2>
          </div>
          <p>
            Search your workspace’s documents. Get relevant excerpts and
            AI-selected quotations you can trace back to the original.
          </p>
        </div>
        <div className="knowledge-demo">
          <article className="source-document" id="sample-source" tabIndex={-1}>
            <div className="panel-label">
              <FileTextIcon size={18} aria-hidden="true" />
              Launch brief<span>Sample document</span>
            </div>
            <div className="document-content">
              <p className="document-workspace">PRODUCT TEAM / DOCUMENTS</p>
              <h3>Onboarding launch</h3>
              <p>A clearer first experience for every new team.</p>
              <h4>Release criteria</h4>
              <blockquote>{knowledgeExcerpt}</blockquote>
              <p className="document-afterword">
                Each stage depends on the previous one. Review the complete
                journey before launch.
              </p>
            </div>
          </article>
          <div className="answer-panel">
            <div className="example-query">
              <MagnifyingGlassIcon size={19} aria-hidden="true" />
              <p>When is onboarding ready to launch?</p>
            </div>
            <div className="answer-content">
              <div className="answer-label">
                <SparkleIcon size={18} weight="fill" aria-hidden="true" />
                Answer from your workspace
              </div>
              <QuotesIcon
                className="quote-icon"
                size={25}
                weight="fill"
                aria-hidden="true"
              />
              <blockquote>{knowledgeExcerpt}</blockquote>
              <a className="source-citation" href="#sample-source">
                <FileTextIcon size={15} aria-hidden="true" />
                Launch brief · Release criteria
                <ArrowRightIcon size={15} aria-hidden="true" />
              </a>
            </div>
            <p className="knowledge-note">
              Illustrative question and exact source quotation.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

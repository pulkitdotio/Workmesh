import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CircleHalfIcon,
  CircleIcon,
  FileTextIcon,
  GitBranchIcon,
  ListChecksIcon,
} from "@phosphor-icons/react/ssr";
import { previewTasks } from "./fixtures";
import { DemoStamp, ProjectWindow } from "./product-scenes";

export function ProductPreview() {
  return (
    <section
      className="mm-section mm-product"
      id="product"
      aria-labelledby="product-heading"
      tabIndex={-1}
    >
      <div className="mm-container">
        <div className="mm-section-head">
          <h2 id="product-heading">
            Keep the plan
            <br />
            <span>connected to the work.</span>
          </h2>
          <p>
            A brief becomes a proposal. A decision becomes shared work. Keep the
            tasks, dependencies and knowledge connected to the project they
            belong to.
          </p>
        </div>
        <DemoStamp />
        <div className="mm-showcase">
          <figure className="mm-showcase-item mm-project-tile">
            <div className="mm-tile-art">
              <ProjectWindow compact />
            </div>
            <figcaption>
              <a href="#team-work">
                A shared project <ArrowUpRightIcon aria-hidden="true" />
              </a>
              <p>One view of the work your team is moving forward.</p>
            </figcaption>
          </figure>
          <figure className="mm-showcase-item mm-task-tile">
            <div className="mm-tile-art">
              <div className="mm-task-fragment mm-ui">
                <span className="mm-meta">ONB-01</span>
                <strong>Backend API</strong>
                <p>Connect authentication and session validation.</p>
                <dl>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <CircleHalfIcon aria-hidden="true" /> In progress
                    </dd>
                  </div>
                  <div>
                    <dt>Owner</dt>
                    <dd>
                      <span className="mm-avatar">RK</span>
                    </dd>
                  </div>
                  <div>
                    <dt>Due date</dt>
                    <dd className="mm-warning">Nov 14 · Overdue</dd>
                  </div>
                </dl>
                <div className="mm-fragment-after">
                  <GitBranchIcon aria-hidden="true" />
                  <span>
                    Precedes
                    <br />
                    <b>Frontend Integration</b>
                  </span>
                </div>
              </div>
            </div>
            <figcaption>
              <a href="#team-work">
                Work, with context <ArrowUpRightIcon aria-hidden="true" />
              </a>
              <p>Owners, status and the next step.</p>
            </figcaption>
          </figure>
          <figure className="mm-showcase-item mm-proposal-tile">
            <div className="mm-tile-art">
              <div className="mm-proposal-fragment mm-ui">
                <span className="mm-meta">Plan Studio</span>
                <strong>Onboarding launch</strong>
                <span className="mm-pending">
                  <CircleIcon aria-hidden="true" /> Pending review
                </span>
                <ol>
                  {previewTasks.map((task, i) => (
                    <li key={task.id}>
                      <span>{i + 1}</span>
                      {task.title}
                    </li>
                  ))}
                </ol>
                <p>
                  Proposed work.
                  <br />
                  Your decision.
                </p>
              </div>
            </div>
            <figcaption>
              <a href="#how-it-works">
                A considered plan <ArrowUpRightIcon aria-hidden="true" />
              </a>
              <p>AI proposes. A human approves.</p>
            </figcaption>
          </figure>
          <figure className="mm-showcase-item mm-knowledge-tile">
            <div className="mm-tile-art">
              <div className="mm-document-fragment mm-ui">
                <FileTextIcon size={20} aria-hidden="true" />
                <strong>Launch brief</strong>
                <span className="mm-meta">Release criteria</span>
                <p>
                  Authentication API, frontend integration, and end-to-end QA.
                </p>
                <div className="mm-fragment-source">
                  <span>[1]</span> A source behind
                  <br />
                  every answer.
                </div>
              </div>
            </div>
            <figcaption>
              <a href="#knowledge">
                Knowledge, grounded <ArrowUpRightIcon aria-hidden="true" />
              </a>
              <p>Answers linked to your documents.</p>
            </figcaption>
          </figure>
        </div>
        <a className="mm-text-link mm-product-next" href="#how-it-works">
          <ListChecksIcon aria-hidden="true" /> See how a brief becomes a plan{" "}
          <ArrowRightIcon aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

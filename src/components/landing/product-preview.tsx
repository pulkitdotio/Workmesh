import {
  CaretRightIcon,
  CircleHalfIcon,
  CircleIcon,
  FolderSimpleIcon,
  FileTextIcon,
  ArrowRightIcon,
} from "@phosphor-icons/react/ssr";
import { previewTasks } from "./fixtures";

export function ProductPreview() {
  return (
    <section
      className="product-reveal"
      id="product"
      aria-labelledby="product-heading"
      tabIndex={-1}
    >
      <div className="landing-container">
        <div className="product-lead">
          <h2 id="product-heading">A shared view of what comes next.</h2>
          <p>
            Projects, tasks, and the dependencies between them.
            <br className="desktop-break" /> Clear enough for the whole team to
            follow.
          </p>
        </div>
        <figure
          className="work-scene"
          aria-label="Synthetic onboarding project preview"
        >
          <div className="work-topline">
            <div>
              Product team
              <CaretRightIcon size={14} aria-hidden="true" />
              <span>Onboarding launch</span>
            </div>
            <span className="preview-disclosure">Illustrative preview</span>
          </div>
          <div className="work-layout">
            <aside
              className="work-sidebar"
              aria-label="Example workspace sidebar"
            >
              <div className="team-identity">
                <span>P</span>Product team
              </div>
              <div className="workspace-entry selected">
                <FolderSimpleIcon size={17} aria-hidden="true" />
                Projects
              </div>
              <div className="workspace-entry">
                <FileTextIcon size={17} aria-hidden="true" />
                Documents
              </div>
              <div className="project-location">Onboarding launch</div>
              <div className="workspace-scope">
                Team workspace
                <br />
                <span>Shared project context</span>
              </div>
            </aside>
            <div className="work-main">
              <div className="work-project-title">
                <h3>Onboarding launch</h3>
                <span className="project-state">
                  <CircleHalfIcon size={16} aria-hidden="true" />
                  Active
                </span>
              </div>
              <p className="project-purpose">
                From sign-in to a team’s first project.
              </p>
              <table className="work-table">
                <caption className="sr-only">
                  Four synthetic tasks in the onboarding project
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col">Status</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {previewTasks.map((task, index) => (
                    <tr
                      key={task.id}
                      className={index === 0 ? "context-row" : undefined}
                    >
                      <td>
                        <span className="work-task-id">{task.id}</span>
                        {task.kind === "progress" ? (
                          <CircleHalfIcon size={17} aria-hidden="true" />
                        ) : (
                          <CircleIcon size={17} aria-hidden="true" />
                        )}
                        <span>{task.title}</span>
                      </td>
                      <td>{task.status}</td>
                      <td>{task.priority}</td>
                      <td className={index === 0 ? "overdue-date" : undefined}>
                        {task.date}
                        {index === 0 && (
                          <span
                            className="collapsed-overdue"
                            aria-hidden="true"
                          >
                            {" · Overdue"}
                          </span>
                        )}
                        {index === 0 && (
                          <span className="sr-only">
                            , overdue in this example
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="work-chain">
                <span>Depends on the work before it</span>
                <p>
                  Backend API <ArrowRightIcon size={14} aria-hidden="true" />{" "}
                  Frontend Integration{" "}
                  <ArrowRightIcon size={14} aria-hidden="true" /> QA{" "}
                  <ArrowRightIcon size={14} aria-hidden="true" /> Launch
                </p>
              </div>
            </div>
            <aside
              className="task-context"
              aria-label="Example selected task context"
            >
              <div className="context-label">
                Selected task <span>ONB-01</span>
              </div>
              <h4>Backend API</h4>
              <p>Connect authentication and session validation.</p>
              <dl>
                <div>
                  <dt>Status</dt>
                  <dd>In progress</dd>
                </div>
                <div>
                  <dt>Priority</dt>
                  <dd>High</dd>
                </div>
                <div>
                  <dt>Assignee</dt>
                  <dd>RK</dd>
                </div>
                <div>
                  <dt>Due date</dt>
                  <dd className="overdue-date">Nov 14 · Overdue</dd>
                </div>
              </dl>
              <div className="context-dependent">
                <span>Work that depends on this</span>
                <p>Frontend Integration</p>
                <small>QA and Launch follow downstream.</small>
              </div>
            </aside>
          </div>
          <figcaption>
            One illustrative project, shown throughout this page. Sample
            snapshot: November 15.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

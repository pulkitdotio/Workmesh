import {
  SquaresFourIcon,
  FolderSimpleIcon,
  FileTextIcon,
  GitBranchIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CircleHalfIcon,
  CircleIcon,
  FlagIcon,
} from "@phosphor-icons/react/ssr";
import { Brand } from "./shared";
import { previewTasks } from "./fixtures";

export function ProductPreview() {
  return (
    <section
      className="product-section"
      id="product"
      aria-labelledby="product-heading"
      tabIndex={-1}
    >
      <div className="container">
        <div className="section-intro product-intro">
          <div>
            <p className="eyebrow">A clearer way to work</p>
            <h2 id="product-heading">
              The whole project.
              <br />
              <span>One shared perspective.</span>
            </h2>
          </div>
          <p>
            Bring your team’s tasks, dependencies, and knowledge together. See
            what needs attention and what comes next.
          </p>
        </div>
        <figure
          className="workspace-preview"
          aria-label="Synthetic onboarding project preview"
        >
          <div className="preview-chrome">
            <span className="window-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>AI Work OS / Product team</span>
            <span className="example-badge">Illustrative preview</span>
          </div>
          <div className="workspace-layout">
            <aside
              className="preview-sidebar"
              aria-label="Example workspace sidebar"
            >
              <Brand />
              <div className="workspace-name">
                <span className="workspace-avatar">P</span>Product team
                <span className="muted">⌄</span>
              </div>
              <div className="sidebar-item">
                <SquaresFourIcon size={17} aria-hidden="true" />
                Workspace
              </div>
              <div className="sidebar-item sidebar-active">
                <FolderSimpleIcon size={17} aria-hidden="true" />
                Projects
              </div>
              <div className="sidebar-item">
                <FileTextIcon size={17} aria-hidden="true" />
                Documents
              </div>
              <p className="sidebar-label">PROJECTS</p>
              <div className="sidebar-project">
                <span className="project-dot" />
                Onboarding launch
              </div>
              <div className="sidebar-bottom">
                A space for your team’s work.
              </div>
            </aside>
            <div className="preview-main">
              <div className="preview-breadcrumb">
                Projects <CaretRightIcon size={12} aria-hidden="true" />
                <span>Onboarding launch</span>
              </div>
              <div className="project-title">
                <div>
                  <p className="eyebrow">Product team</p>
                  <h3>Onboarding launch</h3>
                  <p>A simpler path from sign-up to first project.</p>
                </div>
                <span className="status-badge">
                  <span />
                  Active
                </span>
              </div>
              <div className="preview-view-label">
                <SquaresFourIcon size={16} aria-hidden="true" />
                Project tasks<span>5 tasks</span>
              </div>
              <div className="task-table-wrap">
                <table className="task-table">
                  <caption className="sr-only">
                    Five synthetic tasks in the onboarding project
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Task</th>
                      <th scope="col">Status</th>
                      <th scope="col">Priority</th>
                      <th scope="col">Assignee</th>
                      <th scope="col">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewTasks.map((task) => (
                      <tr key={task.id}>
                        <td>
                          <span className="task-id">{task.id}</span>
                          <span
                            className={`task-symbol ${task.kind}`}
                            aria-hidden="true"
                          >
                            {task.kind === "done" ? (
                              <CheckCircleIcon weight="fill" size={17} />
                            ) : task.kind === "progress" ? (
                              <CircleHalfIcon size={17} />
                            ) : (
                              <CircleIcon size={17} />
                            )}
                          </span>
                          <span>{task.title}</span>
                        </td>
                        <td>
                          <span className={`table-status ${task.kind}`}>
                            {task.status}
                          </span>
                        </td>
                        <td>
                          <FlagIcon
                            size={13}
                            weight={
                              task.priority === "High" ? "fill" : "regular"
                            }
                            aria-hidden="true"
                          />
                          {task.priority}
                        </td>
                        <td>
                          <span
                            className="avatar"
                            aria-label={`Example team member ${task.assignee}`}
                          >
                            {task.assignee}
                          </span>
                        </td>
                        <td>{task.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="preview-dependency">
                <GitBranchIcon size={18} aria-hidden="true" />
                <div>
                  <strong>Work is connected.</strong>
                  <span>
                    Authentication API → Frontend integration → QA → Launch
                  </span>
                </div>
              </div>
            </div>
          </div>
          <figcaption>
            Sample project and team. A preview of the workspace experience.
          </figcaption>
        </figure>
        <div className="product-principles">
          <p>
            <SquaresFourIcon size={19} aria-hidden="true" />A shared home for
            work
          </p>
          <p>
            <GitBranchIcon size={19} aria-hidden="true" />
            Dependencies you can follow
          </p>
          <p>
            <FileTextIcon size={19} aria-hidden="true" />
            Knowledge with context
          </p>
        </div>
      </div>
    </section>
  );
}

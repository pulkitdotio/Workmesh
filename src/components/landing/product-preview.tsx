import {
  ArrowRightIcon,
  CaretRightIcon,
  CircleHalfIcon,
  CircleIcon,
  FileTextIcon,
  FolderSimpleIcon,
  ListChecksIcon,
  StackIcon,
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
          <h2 id="product-heading">
            Your project,
            <br />
            in working order.
          </h2>
          <p>
            Keep the brief, the work, and what’s blocking it in one shared
            workspace. Everyone can see the next move.
          </p>
        </div>
        <figure
          className="work-scene"
          aria-label="Illustrative preview: synthetic onboarding project, snapshot November 15"
        >
          <div className="scene-topline">
            <span className="scene-breadcrumb">
              Product team <CaretRightIcon size={14} aria-hidden="true" />{" "}
              Projects
            </span>
            <span className="scene-disclosure">
              Illustrative preview · Nov 15
            </span>
          </div>
          <div className="work-layout">
            <aside
              className="work-sidebar"
              aria-label="Example workspace context"
            >
              <span className="team-identity">
                <span>P</span> Product team
              </span>
              <div className="workspace-entry selected">
                <FolderSimpleIcon size={17} aria-hidden="true" /> Projects
              </div>
              <div className="workspace-entry">
                <FileTextIcon size={17} aria-hidden="true" /> Knowledge
              </div>
              <div className="sidebar-project">
                <span /> Onboarding launch
              </div>
              <div className="sidebar-foot">
                <StackIcon size={16} aria-hidden="true" /> Team workspace
              </div>
            </aside>
            <div className="work-main">
              <div className="work-project-title">
                <h3>Onboarding launch</h3>
                <span className="scene-status">
                  <CircleHalfIcon size={15} aria-hidden="true" /> Active
                </span>
              </div>
              <p className="project-purpose">
                From sign-in to a team’s first project.
              </p>
              <div className="work-view-label">
                <ListChecksIcon size={17} aria-hidden="true" /> Tasks{" "}
                <span>4 work items</span>
              </div>
              <table className="work-table">
                <caption className="sr-only">
                  Four synthetic tasks with current status, owner and due date
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Task</th>
                    <th scope="col">Status</th>
                    <th scope="col">Owner</th>
                    <th scope="col">Due date</th>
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
                      <td>
                        <span className="task-owner">{task.assignee}</span>
                      </td>
                      <td className={index === 0 ? "overdue-date" : undefined}>
                        {task.date}
                        {index === 0 && (
                          <span className="overdue-note">Overdue</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="work-context">
                <div>
                  <span className="scene-label">Selected task · ONB-01</span>
                  <h4>Backend API</h4>
                  <p>Connect authentication and session validation.</p>
                </div>
                <div className="work-next">
                  <span className="scene-label">Next dependency</span>
                  <p>
                    <ArrowRightIcon size={18} aria-hidden="true" /> Frontend
                    Integration
                  </p>
                  <span>Waiting for Backend API to finish</span>
                </div>
              </div>
            </div>
          </div>
        </figure>
        <div className="product-footline">
          <p>A shared place for projects, tasks and team knowledge.</p>
          <a href="#how-it-works">
            Start with a plan <ArrowRightIcon size={17} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

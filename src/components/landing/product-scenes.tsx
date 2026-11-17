import {
  ArrowRightIcon,
  CircleHalfIcon,
  CircleIcon,
  GitBranchIcon,
} from "@phosphor-icons/react/ssr";
import { previewTasks } from "./fixtures";

export function DemoStamp() {
  return (
    <p className="mm-demo-label">
      Onboarding launch <span aria-hidden="true">·</span> Synthetic project{" "}
      <span aria-hidden="true">·</span> Nov 15 snapshot
    </p>
  );
}

export function ProjectWindow() {
  return (
    <div className="mm-project-window mm-ui">
      <div className="mm-project-title">
        <h3>Onboarding launch</h3>
        <span className="mm-meta">4 tasks</span>
      </div>
      <div className="mm-project-body">
        <div className="mm-app-task-list">
          <table>
            <caption className="sr-only">
              Four synthetic tasks, with owners and due dates, snapshot November
              15
            </caption>
            <thead>
              <tr>
                <th scope="col">Task</th>
                <th scope="col">Status</th>
                <th scope="col">Owner</th>
                <th scope="col">Due</th>
              </tr>
            </thead>
            <tbody>
              {previewTasks.map((task, i) => (
                <tr
                  key={task.id}
                  className={i === 0 ? "mm-row-current" : undefined}
                >
                  <td>
                    {i === 0 ? (
                      <CircleHalfIcon aria-hidden="true" />
                    ) : (
                      <CircleIcon aria-hidden="true" />
                    )}
                    <strong>{task.title}</strong>
                  </td>
                  <td>{task.status}</td>
                  <td>
                    <span className="mm-avatar">{task.assignee}</span>
                  </td>
                  <td className={i === 0 ? "mm-warning" : undefined}>
                    {task.date}
                    {i === 0 && <span className="mm-overdue">Overdue</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <aside
          className="mm-project-summary"
          aria-label="Selected task details"
        >
          <span className="mm-meta">Selected task · ONB-01</span>
          <h4>Backend API</h4>
          <p>Connect authentication and session validation.</p>
          <dl>
            <div>
              <dt>Owner</dt>
              <dd>
                <span className="mm-avatar">RK</span>
              </dd>
            </div>
            <div>
              <dt>Due</dt>
              <dd className="mm-warning">Nov 14 · Overdue</dd>
            </div>
          </dl>
          <div className="mm-task-prerequisite">
            <GitBranchIcon aria-hidden="true" />
            <span>
              Precedes <strong>Frontend Integration</strong>
            </span>
          </div>
        </aside>
      </div>
      <div className="mm-app-bottom">
        <GitBranchIcon aria-hidden="true" />
        <span>
          Backend API <ArrowRightIcon aria-hidden="true" /> Frontend Integration{" "}
          <ArrowRightIcon aria-hidden="true" /> QA{" "}
          <ArrowRightIcon aria-hidden="true" /> Launch
        </span>
      </div>
    </div>
  );
}

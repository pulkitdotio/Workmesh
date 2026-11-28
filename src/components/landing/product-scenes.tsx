import {
  CircleHalfIcon,
  CircleIcon,
  FlagPennantIcon,
} from "@phosphor-icons/react/ssr";
import { previewTasks } from "./fixtures";

export function ProjectSchedule() {
  return (
    <figure className="mm-schedule" aria-labelledby="schedule-heading">
      <figcaption className="mm-schedule-caption">
        <h3 id="schedule-heading">Onboarding launch</h3>
        <span className="mm-demo-label">Example project · Nov 15 snapshot</span>
      </figcaption>
      <div className="mm-schedule-grid mm-schedule-labels" aria-hidden="true">
        <span>Task</span>
        <span>Owner</span>
        <span>Status</span>
        <div className="mm-schedule-days">
          {previewTasks.map(({ date }) => (
            <span key={date}>{date}</span>
          ))}
        </div>
      </div>
      <ul
        className="mm-schedule-list"
        role="list"
        aria-label="Tasks and due dates"
      >
        {previewTasks.map((task) => (
          <li className="mm-schedule-grid" key={task.id}>
            <div className="mm-schedule-task">
              <code>{task.id}</code>
              <strong>{task.title}</strong>
            </div>
            <span className="mm-schedule-owner">
              <span className="sr-only">Owner </span>
              {task.assignee}
            </span>
            <span className="mm-schedule-status">
              {task.kind === "progress" ? (
                <CircleHalfIcon aria-hidden="true" />
              ) : (
                <CircleIcon aria-hidden="true" />
              )}
              {task.status}
            </span>
            <span className="mm-compact-due">
              <span className="sr-only">Due </span>
              {task.date}
            </span>
            <div className="mm-schedule-days" aria-hidden="true">
              {previewTasks.map(({ id }) => (
                <span className="mm-schedule-cell" key={id}>
                  {id === task.id &&
                    (task.riskState === "Overdue" ? (
                      <span className="mm-overdue">Overdue</span>
                    ) : (
                      <FlagPennantIcon />
                    ))}
                </span>
              ))}
            </div>
            {task.riskState === "Overdue" && (
              <span className="mm-compact-overdue">Overdue</span>
            )}
          </li>
        ))}
      </ul>
      <div className="mm-schedule-key" aria-hidden="true">
        <FlagPennantIcon /> Due date
      </div>
    </figure>
  );
}

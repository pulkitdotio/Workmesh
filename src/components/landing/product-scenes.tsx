import {
  ArrowRightIcon,
  CaretDownIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CircleHalfIcon,
  CircleIcon,
  FileTextIcon,
  FolderSimpleIcon,
  GitBranchIcon,
  ListChecksIcon,
  LockSimpleIcon,
  SquaresFourIcon,
  UsersIcon,
} from "@phosphor-icons/react/ssr";
import { previewTasks } from "./fixtures";

export function DemoStamp({ proposal = false }: { proposal?: boolean }) {
  return (
    <p className="mm-demo-label">
      Synthetic {proposal ? "proposal" : "project"}{" "}
      <span aria-hidden="true">·</span> Snapshot Nov 15
    </p>
  );
}

function WorkspaceRail() {
  return (
    <div className="mm-app-rail" aria-label="Illustrated workspace navigation">
      <div className="mm-app-identity">
        <span className="mm-team-mark">P</span> Product team{" "}
        <CaretDownIcon aria-hidden="true" />
      </div>
      <div>
        <SquaresFourIcon aria-hidden="true" /> Overview
      </div>
      <div className="mm-selected">
        <FolderSimpleIcon aria-hidden="true" /> Projects
      </div>
      <div>
        <ListChecksIcon aria-hidden="true" /> Plan Studio
      </div>
      <div>
        <FileTextIcon aria-hidden="true" /> Knowledge
      </div>
      <div>
        <UsersIcon aria-hidden="true" /> Team
      </div>
      <span className="mm-rail-label">Your projects</span>
      <div className="mm-rail-project">
        <span /> Onboarding launch
      </div>
      <div className="mm-rail-bottom">
        <LockSimpleIcon aria-hidden="true" /> Workspace members
      </div>
    </div>
  );
}

export function ProjectWindow({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`mm-app-window mm-ui ${compact ? "mm-app-compact" : ""}`}>
      {!compact && <WorkspaceRail />}
      <div className="mm-app-content">
        <div className="mm-app-breadcrumb">
          <FolderSimpleIcon aria-hidden="true" /> Projects{" "}
          <CaretRightIcon aria-hidden="true" /> Onboarding launch
        </div>
        <div className="mm-app-title">
          <div>
            <strong>Onboarding launch</strong>
            <p>From sign-in to a team’s first project.</p>
          </div>
          <span className="mm-state">
            <CircleHalfIcon aria-hidden="true" /> Active
          </span>
        </div>
        <div className="mm-app-views" aria-label="Illustrated project views">
          <span className={compact ? undefined : "mm-view-current"}>
            <ListChecksIcon aria-hidden="true" /> Tasks
          </span>
          <span className={compact ? "mm-view-current" : undefined}>
            <SquaresFourIcon aria-hidden="true" /> Board
          </span>
          <span>
            <GitBranchIcon aria-hidden="true" /> Dependencies
          </span>
          <span>Risks</span>
        </div>
        {compact ? (
          <>
            <div
              className="mm-mini-board"
              aria-label="Two selected tasks from the four-task project"
            >
              <div>
                <span className="mm-board-label">
                  <CircleHalfIcon aria-hidden="true" /> In progress{" "}
                  <span>1</span>
                </span>
                <div className="mm-board-task">
                  <span className="mm-meta">ONB-01</span>
                  <strong>Backend API</strong>
                  <span className="mm-board-task-bottom">
                    <span className="mm-warning">Nov 14</span>
                    <span className="mm-avatar">RK</span>
                  </span>
                </div>
              </div>
              <div>
                <span className="mm-board-label">
                  <CircleIcon aria-hidden="true" /> To do <span>3</span>
                </span>
                {previewTasks.slice(1, 2).map((task) => (
                  <div className="mm-board-task" key={task.id}>
                    <span className="mm-meta">{task.id}</span>
                    <strong>{task.title}</strong>
                    <span className="mm-board-task-bottom">
                      <span>{task.date}</span>
                      <span className="mm-avatar">{task.assignee}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mm-preview-relationship">
              <GitBranchIcon aria-hidden="true" />
              <p>
                <strong>Frontend Integration</strong> is waiting for Backend API
              </p>
            </div>
          </>
        ) : (
          <div className="mm-app-work">
            <div className="mm-app-task-list">
              <table>
                <caption className="sr-only">
                  Four synthetic tasks in the Onboarding launch project,
                  snapshot November 15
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
                      className={i === 0 ? "mm-row-current" : undefined}
                      key={task.id}
                    >
                      <td>
                        <span className="mm-task-reference">{task.id}</span>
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
              <div className="mm-app-chain">
                <GitBranchIcon aria-hidden="true" />
                <span>
                  Backend API <ArrowRightIcon aria-hidden="true" /> Frontend
                  Integration <ArrowRightIcon aria-hidden="true" /> QA{" "}
                  <ArrowRightIcon aria-hidden="true" /> Launch
                </span>
              </div>
            </div>
            <div className="mm-task-discussion">
              <span className="mm-meta">Selected task · ONB-01</span>
              <strong>Backend API</strong>
              <p>Connect authentication and session validation.</p>
              <div className="mm-discussion-person">
                <span className="mm-avatar">RK</span>
                <span>
                  RK <small>Task owner</small>
                </span>
              </div>
              <blockquote>
                Session validation is in progress. Frontend integration follows
                once the API is ready.
              </blockquote>
              <div className="mm-discussion-dependency">
                <GitBranchIcon aria-hidden="true" />
                <span>
                  Unblocks
                  <br />
                  <b>Frontend Integration</b>
                </span>
              </div>
            </div>
          </div>
        )}
        <div className="mm-app-bottom">
          <span>
            <CheckCircleIcon aria-hidden="true" />{" "}
            {compact
              ? "2 of 4 tasks shown"
              : "Shared project · 4 tasks · 3 dependency edges"}
          </span>
          <span>Synthetic demo</span>
        </div>
      </div>
    </div>
  );
}

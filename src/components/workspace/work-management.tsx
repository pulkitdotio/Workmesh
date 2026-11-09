"use client";

import Link from "next/link";
import { useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/frontend/api/client";
import {
  canAdmin,
  canEdit,
  type Member,
  type Project,
  type Task,
} from "@/frontend/api/types";
import {
  dateTime,
  label,
  shortDate,
  useNow,
  useAction,
  useInvalidateWorkspace,
  usePaged,
} from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import { useNotice } from "./providers";
import {
  BackLink,
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  LinkButton,
  LoadMore,
  Loading,
  PageHeading,
  Panel,
} from "./ui";
import {
  ConfirmDelete,
  CreateTask,
  memberName,
  taskPriorities,
  taskStates,
} from "./work-forms";
import { ProjectEditor } from "./project-form";
import { TaskDetail } from "./task-detail";
import { ProjectRisks } from "./work-risks";

const Dependencies = dynamic(
  () =>
    import("./work-dependencies").then((module) => module.ProjectDependencies),
  { loading: () => <Loading label="Loading dependency tools" /> },
);
type Filters = { status: string; priority: string; assigneeId: string };
export function useProjectTasks(projectId: string, filters?: Filters) {
  const { workspace } = useWorkspace();
  return usePaged<Task>(
    ["workspace", workspace.id, "tasks", projectId, filters ?? "all"],
    (cursor, signal) =>
      api.tasks(
        workspace.id,
        projectId,
        {
          cursor,
          limit: 20,
          status: filters?.status || undefined,
          priority: filters?.priority || undefined,
          assigneeId: filters?.assigneeId || undefined,
        },
        signal,
      ),
  );
}
export const isOverdue = (task: Task, now: number) =>
  task.status !== "done" &&
  !!task.dueAt &&
  new Date(task.dueAt).valueOf() < now;

export function ProjectWorkspace({
  projectId,
  view = "overview",
}: {
  projectId: string;
  view?: string;
}) {
  const { workspace, base } = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const taskId = params.get("task");
  const [editing, setEditing] = useState(false);
  const notify = useNotice();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const project = useQuery({
    queryKey: ["workspace", workspace.id, "project", projectId],
    queryFn: ({ signal }) => api.project(workspace.id, projectId, signal),
  });
  if (project.isPending) return <Loading label="Loading project" />;
  if (project.isError || !project.data)
    return (
      <ErrorNotice
        error={project.error}
        retry={() => {
          void project.refetch();
        }}
      />
    );
  const value = project.data.data;
  const root = `${base}/projects/${projectId}`;
  const tabs = ["overview", "tasks", "board", "dependencies", "risks"];
  function closeTask() {
    const next = new URLSearchParams(params);
    next.delete("task");
    router.replace(pathname + (next.size ? `?${next}` : ""), { scroll: false });
  }
  return (
    <>
      <BackLink href={`${base}/projects`}>All projects</BackLink>
      <PageHeading
        key={value.id}
        title={value.name}
        compactMobile
        description={value.description ?? undefined}
        action={<CreateTask projectId={projectId} />}
      />
      <div className="aw-project-meta">
        <Badge value={value.status} />
        <span>Updated {shortDate(value.updatedAt)}</span>
        {canEdit(workspace.role) && (
          <Button variant="ghost" onClick={() => setEditing(true)}>
            Edit project
          </Button>
        )}
      </div>
      <nav aria-label="Project views">
        <div className="aw-tabs aw-project-tab-links">
          {tabs.map((tab) => (
            <Link
              key={tab}
              href={tab === "overview" ? root : `${root}/${tab}`}
              aria-current={view === tab ? "page" : undefined}
            >
              {label(tab)}
            </Link>
          ))}
        </div>
        <div className="aw-project-view-select">
          <Field label="Project view">
            {(id) => (
              <select
                id={id}
                className="aw-select"
                value={view}
                onChange={(event) =>
                  router.push(
                    event.target.value === "overview"
                      ? root
                      : `${root}/${event.target.value}`,
                  )
                }
              >
                {tabs.map((tab) => (
                  <option key={tab} value={tab}>
                    {label(tab)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </nav>
      {view === "overview" ? (
        <ProjectOverview project={value} />
      ) : view === "tasks" ? (
        <TaskList projectId={projectId} />
      ) : view === "board" ? (
        <TaskBoard projectId={projectId} />
      ) : view === "dependencies" ? (
        <Dependencies projectId={projectId} />
      ) : view === "risks" ? (
        <ProjectRisks projectId={projectId} />
      ) : (
        <EmptyState
          title="Project view not found"
          description="Choose one of the project views above."
        />
      )}
      {view === "overview" && canAdmin(workspace.role) && (
        <div className="aw-danger-zone">
          <h2>Delete project</h2>
          <p>
            Removes the project, its tasks, comments and dependencies. Unlink
            any knowledge documents first.
          </p>
          <ConfirmDelete
            name={value.name}
            title="Delete this project?"
            description="This permanently removes the project and its work. Linked documents must be unlinked before deletion."
            buttonText="Delete project"
            action={() => api.deleteProject(workspace.id, projectId)}
            onDone={() => {
              void invalidate();
              notify("Project deleted");
              router.push(`${base}/projects`);
            }}
          />
        </div>
      )}
      {editing && (
        <ProjectEditor
          key={value.id}
          project={value}
          onClose={() => setEditing(false)}
        />
      )}
      {taskId && (
        <TaskDetail
          key={taskId}
          taskId={taskId}
          projectId={projectId}
          onClose={closeTask}
        />
      )}
    </>
  );
}

function ProjectOverview({ project }: { project: Project }) {
  const { base } = useWorkspace();
  const tasks = useProjectTasks(project.id);
  return (
    <div className="aw-two-column">
      <Panel
        title="Work in this project"
        description="A summary of the tasks currently loaded."
        action={
          <LinkButton
            href={`${base}/projects/${project.id}/tasks`}
            variant="ghost"
          >
            View tasks
          </LinkButton>
        }
      >
        {tasks.isPending ? (
          <Loading label="Loading project work" />
        ) : tasks.isError ? (
          <ErrorNotice
            error={tasks.error}
            retry={() => {
              void tasks.refetch();
            }}
          />
        ) : !tasks.items.length ? (
          <div className="aw-quiet-empty">
            <p>No tasks yet. Create the first task to start the work.</p>
          </div>
        ) : (
          <>
            <dl className="aw-status-summary">
              {taskStates.map((status) => (
                <div key={status}>
                  <dt>{label(status)}</dt>
                  <dd>
                    {
                      tasks.items.filter((task) => task.status === status)
                        .length
                    }
                  </dd>
                </div>
              ))}
            </dl>
            <p className="aw-muted aw-list-note">
              {tasks.items.length} tasks loaded
              {tasks.hasNextPage
                ? " · More tasks available"
                : " · All tasks loaded"}
            </p>
          </>
        )}
      </Panel>
      <Panel title="Project details">
        <dl className="aw-key-values">
          <div>
            <dt>Status</dt>
            <dd>
              <Badge value={project.status} />
            </dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{dateTime(project.createdAt)}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{dateTime(project.updatedAt)}</dd>
          </div>
        </dl>
        <div className="aw-inline-actions aw-list-note">
          <LinkButton href={`${base}/projects/${project.id}/dependencies`}>
            Dependencies
          </LinkButton>
          <LinkButton href={`${base}/projects/${project.id}/risks`}>
            Inspect risks
          </LinkButton>
        </div>
      </Panel>
    </div>
  );
}

function TaskList({ projectId }: { projectId: string }) {
  const [filters, setFilters] = useState<Filters>({
    status: "",
    priority: "",
    assigneeId: "",
  });
  const tasks = useProjectTasks(projectId, filters);
  const { workspace } = useWorkspace();
  const members = usePaged<Member>(
    ["workspace", workspace.id, "members"],
    (cursor, signal) =>
      api.members(workspace.id, { cursor, limit: 50 }, signal),
  );
  return (
    <Panel title="Tasks" className="aw-panel-flush">
      <div className="aw-toolbar">
        <Field label="Task status">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={filters.status}
              onChange={(event) =>
                setFilters({ ...filters, status: event.target.value })
              }
            >
              <option value="">All statuses</option>
              {taskStates.map((status) => (
                <option value={status} key={status}>
                  {label(status)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Task priority">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={filters.priority}
              onChange={(event) =>
                setFilters({ ...filters, priority: event.target.value })
              }
            >
              <option value="">All priorities</option>
              {taskPriorities.map((priority) => (
                <option key={priority} value={priority}>
                  {label(priority)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Assigned to">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={filters.assigneeId}
              onChange={(event) =>
                setFilters({ ...filters, assigneeId: event.target.value })
              }
            >
              <option value="">Anyone</option>
              <option value="unassigned">Unassigned</option>
              {members.items.map((member) => (
                <option key={member.id} value={member.userId}>
                  {memberName(member)}
                </option>
              ))}
            </select>
          )}
        </Field>
        {Object.values(filters).some(Boolean) && (
          <Button
            variant="ghost"
            onClick={() =>
              setFilters({ status: "", priority: "", assigneeId: "" })
            }
          >
            Clear filters
          </Button>
        )}
      </div>
      {members.hasNextPage && (
        <LoadMore
          count={members.items.length}
          noun="filter members"
          hasNextPage
          pending={members.isFetchingNextPage}
          onLoad={() => {
            void members.fetchNextPage();
          }}
          error={members.pageError}
        />
      )}{" "}
      {members.isError && (
        <ErrorNotice
          error={members.error}
          compact
          retry={() => {
            void members.refetch();
          }}
        />
      )}
      {tasks.isPending ? (
        <div className="aw-panel-body">
          <Loading label="Loading tasks" />
        </div>
      ) : tasks.isError ? (
        <div className="aw-panel-body">
          <ErrorNotice
            error={tasks.error}
            retry={() => {
              void tasks.refetch();
            }}
          />
        </div>
      ) : !tasks.items.length ? (
        <EmptyState
          title={
            Object.values(filters).some(Boolean)
              ? "No tasks match these filters"
              : "No tasks yet"
          }
          description={
            Object.values(filters).some(Boolean)
              ? "Try another status, priority or assignee."
              : "Use Create task to define the next piece of work."
          }
        />
      ) : (
        <TaskTable tasks={tasks.items} members={members.items} />
      )}
      {!tasks.isPending && !tasks.isError && (
        <LoadMore
          count={tasks.items.length}
          noun="tasks"
          hasNextPage={tasks.hasNextPage}
          pending={tasks.isFetchingNextPage}
          onLoad={() => {
            void tasks.fetchNextPage();
          }}
          error={tasks.pageError}
        />
      )}
    </Panel>
  );
}

export function TaskTable({
  tasks,
  members = [],
}: {
  tasks: Task[];
  members?: Member[];
}) {
  const pathname = usePathname();
  const now = useNow();
  const assignee = (id: string | null) =>
    id
      ? memberName(
          members.find((member) => member.userId === id) ?? {
            userId: id,
            displayName: null,
          },
        )
      : "Unassigned";
  return (
    <>
      <div className="aw-table-wrap aw-desktop-table">
        <table className="aw-table">
          <caption className="aw-visually-hidden">
            Project tasks. Open a title for details and discussion.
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
            {tasks.map((task) => (
              <tr key={task.id}>
                <td>
                  <Link
                    className="aw-row-title"
                    href={`${pathname}?task=${task.id}`}
                    scroll={false}
                  >
                    {task.title}
                  </Link>
                </td>
                <td>
                  <Badge value={task.status} />
                </td>
                <td>
                  <Badge value={task.priority} />
                </td>
                <td>{assignee(task.assigneeId)}</td>
                <td className={isOverdue(task, now) ? "aw-date-overdue" : ""}>
                  {shortDate(task.dueAt)}
                  {isOverdue(task, now) && (
                    <span className="aw-due-label">Overdue</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="aw-mobile-list">
        {tasks.map((task) => (
          <li key={task.id}>
            <Link
              className="aw-row-title"
              href={`${pathname}?task=${task.id}`}
              scroll={false}
            >
              {task.title}
            </Link>
            <div className="aw-mobile-meta">
              <Badge value={task.status} />
              <Badge value={task.priority} />
              <span>{assignee(task.assigneeId)}</span>
              <span className={isOverdue(task, now) ? "aw-date-overdue" : ""}>
                {isOverdue(task, now) ? "Overdue · " : ""}
                {shortDate(task.dueAt)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function TaskBoard({ projectId }: { projectId: string }) {
  const now = useNow();
  const tasks = useProjectTasks(projectId);
  if (tasks.isPending) return <Loading label="Loading board" />;
  if (tasks.isError)
    return (
      <ErrorNotice
        error={tasks.error}
        retry={() => {
          void tasks.refetch();
        }}
      />
    );
  return (
    <>
      <div className="aw-view-note">
        <p>
          {tasks.items.length} tasks loaded
          {tasks.hasNextPage
            ? " · Partial board; load more below"
            : " · All project tasks"}
        </p>
        <span>Move tasks with the status control.</span>
      </div>
      <div className="aw-board">
        {taskStates.map((status) => (
          <section
            className="aw-board-column"
            key={status}
            aria-label={label(status)}
          >
            <h2>
              <Badge value={status} />
              <span>
                {tasks.items.filter((task) => task.status === status).length}
              </span>
            </h2>
            {tasks.items
              .filter((task) => task.status === status)
              .map((task) => (
                <BoardTask
                  key={`${task.id}:${task.updatedAt}`}
                  task={task}
                  now={now}
                />
              ))}
            {!tasks.items.some((task) => task.status === status) && (
              <p className="aw-board-empty">No loaded tasks</p>
            )}
          </section>
        ))}
      </div>
      <LoadMore
        count={tasks.items.length}
        noun="tasks"
        hasNextPage={tasks.hasNextPage}
        pending={tasks.isFetchingNextPage}
        onLoad={() => {
          void tasks.fetchNextPage();
        }}
        error={tasks.pageError}
      />
    </>
  );
}

function BoardTask({ task, now }: { task: Task; now: number }) {
  const { workspace } = useWorkspace();
  const pathname = usePathname();
  const [status, setStatus] = useState(task.status);
  const notify = useNotice();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const move = useAction(
    () => api.updateTask(workspace.id, task.projectId, task.id, { status }),
    () => {
      void invalidate();
      notify("Task status updated");
    },
  );
  return (
    <article className="aw-board-task">
      <Link
        href={`${pathname}?task=${task.id}`}
        className="aw-row-title"
        scroll={false}
      >
        {task.title}
      </Link>
      <div className="aw-mobile-meta">
        <Badge value={task.priority} />
        <span className={isOverdue(task, now) ? "aw-date-overdue" : ""}>
          {isOverdue(task, now) ? "Overdue · " : ""}
          {shortDate(task.dueAt)}
        </span>
      </div>
      {canEdit(workspace.role) && (
        <form
          className="aw-board-move"
          onSubmit={(event) => {
            event.preventDefault();
            void move.run();
          }}
        >
          <Field label={`Move ${task.title}`}>
            {(id) => (
              <select
                id={id}
                className="aw-select"
                value={status}
                disabled={move.pending}
                onChange={(event) =>
                  setStatus(event.target.value as Task["status"])
                }
              >
                {taskStates.map((value) => (
                  <option key={value} value={value}>
                    {label(value)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Button
            variant="secondary"
            type="submit"
            pending={move.pending}
            disabled={status === task.status}
          >
            Move task
          </Button>
          <ErrorNotice error={move.error} compact />
        </form>
      )}
    </article>
  );
}

"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/frontend/api/client";
import type { Project, Task } from "@/frontend/api/types";
import { shortDate, usePaged } from "@/frontend/hooks";
import { useIdentity } from "./providers";
import { useWorkspace } from "./shell";
import { ProjectEditor } from "./project-form";
import { canEdit } from "@/frontend/api/types";
import {
  BackLink,
  Badge,
  EmptyState,
  ErrorNotice,
  LinkButton,
  LoadMore,
  Loading,
  PageHeading,
  Panel,
} from "./ui";

export function ProjectRows({ preview = false }: { preview?: boolean }) {
  const { workspace, base } = useWorkspace();
  const projects = usePaged<Project>(
    ["workspace", workspace.id, "projects", "all"],
    (cursor, signal) =>
      api.projects(workspace.id, { cursor, limit: 20 }, signal),
  );
  return (
    <Panel
      title="Projects"
      className="aw-panel-flush"
      action={
        preview ? (
          <LinkButton href={`${base}/projects`} variant="ghost">
            View projects
          </LinkButton>
        ) : undefined
      }
    >
      {projects.isPending ? (
        <div className="aw-panel-body">
          <Loading label="Loading projects" />
        </div>
      ) : projects.isError ? (
        <div className="aw-panel-body">
          <ErrorNotice
            error={projects.error}
            retry={() => {
              void projects.refetch();
            }}
          />
        </div>
      ) : !projects.items.length ? (
        <EmptyState
          title="No projects yet"
          description="Organize tasks and dependencies in a shared project."
          action={canEdit(workspace.role) ? <ProjectEditor /> : undefined}
        />
      ) : (
        <>
          <div className="aw-table-wrap aw-desktop-table">
            <table className="aw-table">
              <caption className="aw-visually-hidden">
                Projects in {workspace.name}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Status</th>
                  <th scope="col">Updated</th>
                </tr>
              </thead>
              <tbody>
                {projects.items.map((project) => (
                  <tr key={project.id}>
                    <td>
                      <Link
                        className="aw-row-title"
                        href={`${base}/projects/${project.id}`}
                      >
                        {project.name}
                      </Link>
                      {project.description && (
                        <span className="aw-row-description">
                          {project.description}
                        </span>
                      )}
                    </td>
                    <td>
                      <Badge value={project.status} />
                    </td>
                    <td>
                      <time dateTime={project.updatedAt}>
                        {shortDate(project.updatedAt)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="aw-mobile-list">
            {projects.items.map((project) => (
              <li key={project.id}>
                <Link
                  className="aw-row-title"
                  href={`${base}/projects/${project.id}`}
                >
                  {project.name}
                </Link>
                <div className="aw-mobile-meta">
                  <Badge value={project.status} />
                  <span>Updated {shortDate(project.updatedAt)}</span>
                </div>
              </li>
            ))}
          </ul>
          <LoadMore
            count={projects.items.length}
            noun="projects"
            hasNextPage={projects.hasNextPage}
            pending={projects.isFetchingNextPage}
            onLoad={() => {
              void projects.fetchNextPage();
            }}
            error={projects.pageError}
          />
        </>
      )}
    </Panel>
  );
}

export function WorkspaceOverview() {
  const { workspace } = useWorkspace();
  const projects = usePaged<Project>(
    ["workspace", workspace.id, "projects", "all"],
    (cursor, signal) =>
      api.projects(workspace.id, { cursor, limit: 20 }, signal),
  );
  return (
    <>
      <PageHeading
        title="Overview"
        description="Projects, priorities, and work that needs attention."
        action={projects.items.length ? <ProjectEditor /> : undefined}
      />
      {projects.isPending ? (
        <Loading label="Loading projects" />
      ) : projects.isError ? (
        <ErrorNotice
          error={projects.error}
          retry={() => {
            void projects.refetch();
          }}
        />
      ) : !projects.items.length ? (
        <div className="aw-dashboard-empty">
          <EmptyState
            title="Your workspace starts with a project"
            description={
              canEdit(workspace.role)
                ? "Add tasks, connect dependencies, and give your team a shared plan."
                : "Projects will appear here when a workspace member creates one."
            }
            action={<ProjectEditor />}
          />
        </div>
      ) : (
        <div className="aw-stack">
          <div className="aw-overview-summary">
            <span>
              <strong>{projects.items.length}</strong>{" "}
              {projects.items.length === 1 ? "project" : "projects"} loaded
            </span>
            <span>
              <strong>
                {projects.items.filter((p) => p.status === "active").length}
              </strong>{" "}
              active
            </span>
            <span>
              <strong>
                {projects.items.filter((p) => p.status === "completed").length}
              </strong>{" "}
              completed
            </span>
            {projects.hasNextPage && <span>More projects available</span>}
          </div>
          <div className="aw-two-column">
            <ProjectRows preview />
            {projects.items[0] && <FocusWork project={projects.items[0]} />}
          </div>
        </div>
      )}
      <div className="aw-overview-context">
        <span>{workspace.name}</span>
        <span>
          {workspace.role.charAt(0).toUpperCase() + workspace.role.slice(1)}{" "}
          access
        </span>
      </div>
    </>
  );
}

function FocusWork({ project }: { project: Project }) {
  const { workspace, base } = useWorkspace();
  const tasks = usePaged<Task>(
    ["workspace", workspace.id, "overview-tasks", project.id],
    (cursor, signal) =>
      api.tasks(workspace.id, project.id, { cursor, limit: 5 }, signal),
  );
  return (
    <Panel title="Recent work" description={project.name}>
      {tasks.isPending ? (
        <Loading label="Loading recent work" />
      ) : tasks.isError ? (
        <ErrorNotice
          error={tasks.error}
          retry={() => {
            void tasks.refetch();
          }}
        />
      ) : !tasks.items.length ? (
        <div className="aw-quiet-empty">
          <p>No tasks in this project yet.</p>
          <Link className="aw-link" href={`${base}/projects/${project.id}`}>
            Open project to add tasks
          </Link>
        </div>
      ) : (
        <ul className="aw-list">
          {tasks.items.map((task) => (
            <li key={task.id}>
              <div className="aw-list-row">
                <div>
                  <Link
                    className="aw-row-title"
                    href={`${base}/projects/${project.id}?task=${task.id}`}
                  >
                    {task.title}
                  </Link>
                  <p>{shortDate(task.dueAt)}</p>
                </div>
                <Badge value={task.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {tasks.hasNextPage && (
        <p className="aw-muted aw-list-note">
          Showing the latest 5 tasks. Open the project for all work.
        </p>
      )}
    </Panel>
  );
}

export function ProjectIndex() {
  return (
    <>
      <PageHeading
        title="Projects"
        description="Open a project to inspect its work."
        action={<ProjectEditor />}
      />
      <ProjectRows />
    </>
  );
}

export function ProjectRead({ projectId }: { projectId: string }) {
  const { workspace, base } = useWorkspace();
  const project = useQuery({
    queryKey: ["workspace", workspace.id, "project", projectId],
    queryFn: ({ signal }) => api.project(workspace.id, projectId, signal),
  });
  const tasks = usePaged<Task>(
    ["workspace", workspace.id, "tasks", projectId, "all"],
    (cursor, signal) =>
      api.tasks(workspace.id, projectId, { cursor, limit: 20 }, signal),
    !!project.data,
  );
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
  return (
    <>
      <BackLink href={`${base}/projects`}>All projects</BackLink>
      <PageHeading
        title={project.data.data.name}
        description={project.data.data.description ?? undefined}
      />
      <div className="aw-stack">
        <div>
          <Badge value={project.data.data.status} />
        </div>
        <Panel title="Tasks">
          {tasks.isPending ? (
            <Loading label="Loading tasks" />
          ) : tasks.isError ? (
            <ErrorNotice error={tasks.error} />
          ) : !tasks.items.length ? (
            <EmptyState
              title="No tasks yet"
              description="Tasks and dependencies will appear here as your team adds work."
            />
          ) : (
            <ul className="aw-list">
              {tasks.items.map((task) => (
                <li key={task.id}>
                  <div className="aw-list-row">
                    <div>
                      <h3>{task.title}</h3>
                      {task.description && <p>{task.description}</p>}
                    </div>
                    <Badge value={task.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <LoadMore
            count={tasks.items.length}
            noun="tasks"
            hasNextPage={tasks.hasNextPage}
            pending={tasks.isFetchingNextPage}
            onLoad={() => {
              void tasks.fetchNextPage();
            }}
          />
        </Panel>
      </div>
    </>
  );
}

export function AccountView() {
  const identity = useIdentity();
  return (
    <>
      <PageHeading
        title="Account"
        description="Your signed-in identity. Workspace permissions are checked separately."
      />
      <Panel title="Identity">
        <dl className="aw-key-values">
          <div>
            <dt>Email</dt>
            <dd>{identity.email || "Not available"}</dd>
          </div>
          <div>
            <dt>Display name</dt>
            <dd>{identity.user.profile.displayName || "Not set"}</dd>
          </div>
          <div>
            <dt>User ID</dt>
            <dd className="aw-account-id">{identity.user.id}</dd>
          </div>
        </dl>
        <div className="aw-inline-actions" style={{ marginTop: 24 }}>
          <LinkButton href="/app">Choose workspace</LinkButton>
        </div>
      </Panel>
    </>
  );
}

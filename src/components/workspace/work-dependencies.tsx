"use client";

import Link from "next/link";
import { useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { api } from "@/frontend/api/client";
import { canEdit, type Schema } from "@/frontend/api/types";
import {
  shortId,
  useAction,
  useInvalidateWorkspace,
  usePaged,
} from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import { useNotice } from "./providers";
import {
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  LoadMore,
  Loading,
  Panel,
} from "./ui";
import { ConfirmDelete } from "./work-forms";
import { useProjectTasks } from "./work-management";

const WorkGraph = dynamic(() => import("./work-graph"), {
  ssr: false,
  loading: () => <Loading label="Loading graph canvas" />,
});
export function ProjectDependencies({ projectId }: { projectId: string }) {
  const { workspace } = useWorkspace();
  const pathname = usePathname();
  const tasks = useProjectTasks(projectId);
  const dependencies = usePaged<Schema<"Dependency">>(
    ["workspace", workspace.id, "dependencies", projectId],
    (cursor, signal) =>
      api.dependencies(workspace.id, projectId, { cursor, limit: 50 }, signal),
  );
  const [prerequisite, setPrerequisite] = useState("");
  const [dependent, setDependent] = useState("");
  const [listOnly, setListOnly] = useState(false);
  const invalidate = useInvalidateWorkspace(workspace.id);
  const notify = useNotice();
  const add = useAction(
    () =>
      api.addDependency(workspace.id, projectId, {
        prerequisiteTaskId: prerequisite,
        dependentTaskId: dependent,
      }),
    () => {
      setPrerequisite("");
      setDependent("");
      void invalidate();
      notify("Dependency added");
    },
  );
  const taskName = (id: string) =>
    tasks.items.find((task) => task.id === id)?.title ?? `Task ${shortId(id)}`;
  if (tasks.isPending || dependencies.isPending)
    return <Loading label="Loading dependencies" />;
  if (tasks.isError || dependencies.isError)
    return (
      <ErrorNotice
        error={tasks.error ?? dependencies.error}
        retry={() => {
          void tasks.refetch();
          void dependencies.refetch();
        }}
      />
    );
  return (
    <div className="aw-stack">
      <Panel
        title="Dependency graph"
        description="Actual prerequisites and dependents in this project."
        action={
          tasks.items.length > 0 && tasks.items.length <= 150 ? (
            <Button variant="secondary" onClick={() => setListOnly(!listOnly)}>
              {listOnly ? "Show graph" : "Use list"}
            </Button>
          ) : undefined
        }
      >
        <div className="aw-view-note">
          <p>
            {tasks.items.length} tasks · {dependencies.items.length}{" "}
            dependencies loaded
            {tasks.hasNextPage || dependencies.hasNextPage
              ? " · Partial view"
              : ""}
          </p>
        </div>
        {!tasks.items.length ? (
          <EmptyState
            title="No tasks to connect"
            description="Create tasks before adding prerequisites."
          />
        ) : listOnly || tasks.items.length > 150 ? (
          <p className="aw-info">
            The linked list below provides the full keyboard-accessible view of
            loaded connections
            {tasks.items.length > 150
              ? ". This graph exceeds the 150-node rendering limit"
              : ""}
            .
          </p>
        ) : (
          <WorkGraph tasks={tasks.items} dependencies={dependencies.items} />
        )}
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
      </Panel>
      {canEdit(workspace.role) && (
        <Panel
          title="Add a dependency"
          description="The prerequisite must be complete before the dependent can be completed."
        >
          <form
            className="aw-form"
            onSubmit={(event) => {
              event.preventDefault();
              void add.run();
            }}
          >
            <div className="aw-form-row">
              <Field label="Prerequisite task">
                {(id) => (
                  <select
                    id={id}
                    className="aw-select"
                    required
                    value={prerequisite}
                    onChange={(event) => setPrerequisite(event.target.value)}
                  >
                    <option value="">Choose a prerequisite</option>
                    {tasks.items.map((task) => (
                      <option key={task.id} value={task.id}>
                        {task.title}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Dependent task">
                {(id) => (
                  <select
                    id={id}
                    className="aw-select"
                    required
                    value={dependent}
                    onChange={(event) => setDependent(event.target.value)}
                  >
                    <option value="">Choose a dependent</option>
                    {tasks.items
                      .filter((task) => task.id !== prerequisite)
                      .map((task) => (
                        <option key={task.id} value={task.id}>
                          {task.title}
                        </option>
                      ))}
                  </select>
                )}
              </Field>
            </div>
            {tasks.hasNextPage && (
              <p className="aw-muted">
                Choose from loaded tasks. Load more above to find another task.
              </p>
            )}
            <ErrorNotice error={add.error} />
            <div>
              <Button
                type="submit"
                pending={add.pending}
                disabled={
                  !prerequisite || !dependent || prerequisite === dependent
                }
              >
                Add dependency
              </Button>
            </div>
          </form>
        </Panel>
      )}
      <Panel
        title="Dependency list"
        description="Each row is a directed connection. Open either task to inspect its current details."
      >
        {!dependencies.items.length ? (
          <p className="aw-muted">No dependencies have been added.</p>
        ) : (
          <ul className="aw-list">
            {dependencies.items.map((edge) => (
              <li key={edge.id}>
                <div className="aw-dependency-row">
                  <div className="aw-dependency-path">
                    <Link
                      className="aw-link"
                      href={`${pathname}?task=${edge.prerequisiteTaskId}`}
                      scroll={false}
                    >
                      {taskName(edge.prerequisiteTaskId)}
                    </Link>
                    <span>must precede</span>
                    <Link
                      className="aw-link"
                      href={`${pathname}?task=${edge.dependentTaskId}`}
                      scroll={false}
                    >
                      {taskName(edge.dependentTaskId)}
                    </Link>
                  </div>
                  {canEdit(workspace.role) && (
                    <ConfirmDelete
                      name="remove"
                      title="Remove this dependency?"
                      description={`${taskName(edge.prerequisiteTaskId)} will no longer be a prerequisite of ${taskName(edge.dependentTaskId)}.`}
                      buttonText="Remove dependency"
                      action={() =>
                        api.removeDependency(workspace.id, projectId, edge.id)
                      }
                      onDone={() => {
                        void invalidate();
                        notify("Dependency removed");
                      }}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <LoadMore
          count={dependencies.items.length}
          noun="dependencies"
          hasNextPage={dependencies.hasNextPage}
          pending={dependencies.isFetchingNextPage}
          onLoad={() => {
            void dependencies.fetchNextPage();
          }}
          error={dependencies.pageError}
        />
      </Panel>
    </div>
  );
}

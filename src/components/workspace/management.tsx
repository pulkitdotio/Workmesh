"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/frontend/api/client";
import {
  canAdmin,
  canDeleteWorkspace,
  type Schema,
} from "@/frontend/api/types";
import {
  dateTime,
  label,
  shortId,
  useAction,
  useInvalidateWorkspace,
  usePaged,
} from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import { useIdentity, useNotice } from "./providers";
import {
  Badge,
  Button,
  ErrorNotice,
  LoadMore,
  Loading,
  PageHeading,
  Panel,
  PermissionState,
  TextField,
} from "./ui";
import { ConfirmDelete } from "./work-forms";

export function ActivityScreen() {
  const { workspace, base } = useWorkspace();
  return canAdmin(workspace.role) ? (
    <ActivityContent />
  ) : (
    <PermissionState
      href={base}
      title="Activity needs an owner or admin"
      description="Your role can still open workspace projects and knowledge."
    />
  );
}
function ActivityContent() {
  const { workspace } = useWorkspace();
  const activity = usePaged<Schema<"AuditEvent">>(
    ["workspace", workspace.id, "activity"],
    (cursor, signal) =>
      api.activity(workspace.id, { cursor, limit: 20 }, signal),
  );
  return (
    <>
      <PageHeading
        title="Activity"
        description="Audited changes in this workspace."
        action={
          <Button
            variant="secondary"
            onClick={() => {
              void activity.refetch();
            }}
          >
            Refresh activity
          </Button>
        }
      />
      <Panel title="Workspace events" className="aw-panel-flush">
        {activity.isPending ? (
          <div className="aw-panel-body">
            <Loading label="Loading audit activity" />
          </div>
        ) : activity.isError ? (
          <div className="aw-panel-body">
            <ErrorNotice
              error={activity.error}
              retry={() => {
                void activity.refetch();
              }}
            />
          </div>
        ) : !activity.items.length ? (
          <div className="aw-quiet-empty aw-panel-body">
            <p>No audit events are available.</p>
          </div>
        ) : (
          <ol className="aw-activity-list">
            {activity.items.map((event) => (
              <li key={event.id}>
                <div className="aw-activity-mark" aria-hidden="true" />
                <div className="aw-activity-content">
                  <div className="aw-list-row">
                    <h2>{label(event.action.replaceAll(".", " "))}</h2>
                    <time dateTime={event.createdAt}>
                      {dateTime(event.createdAt)}
                    </time>
                  </div>
                  <div className="aw-mobile-meta">
                    <Badge
                      value={
                        event.actorType === "ai_proposal"
                          ? "AI proposal"
                          : event.actorType
                      }
                    />
                    <span>
                      {event.actorUserId
                        ? `Member ${shortId(event.actorUserId)}`
                        : "System"}
                    </span>
                    <span>
                      {label(event.entityType)} · {shortId(event.entityId)}
                    </span>
                  </div>
                  <details className="aw-details">
                    <summary>Event details</summary>
                    <dl className="aw-key-values">
                      <div>
                        <dt>Event ID</dt>
                        <dd>{event.id}</dd>
                      </div>
                      <div>
                        <dt>Entity ID</dt>
                        <dd>{event.entityId}</dd>
                      </div>
                      <div>
                        <dt>Actor ID</dt>
                        <dd>{event.actorUserId ?? "System"}</dd>
                      </div>
                    </dl>
                    <pre className="aw-json">
                      {JSON.stringify(event.metadata, null, 2)}
                    </pre>
                  </details>
                </div>
              </li>
            ))}
          </ol>
        )}
        <LoadMore
          count={activity.items.length}
          noun="events"
          hasNextPage={activity.hasNextPage}
          pending={activity.isFetchingNextPage}
          onLoad={() => {
            void activity.fetchNextPage();
          }}
          error={activity.pageError}
        />
      </Panel>
    </>
  );
}

export function WorkspaceSettings() {
  const { workspace, refreshWorkspace } = useWorkspace();
  const router = useRouter();
  const cache = useQueryClient();
  const identity = useIdentity();
  const notice = useNotice();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const [name, setName] = useState(workspace.name);
  const save = useAction(
    () => api.updateWorkspace(workspace.id, { name: name.trim() }),
    () => {
      void invalidate();
      void cache.invalidateQueries({ queryKey: ["workspaces"] });
      refreshWorkspace();
      notice("Workspace renamed");
    },
  );
  return (
    <>
      <PageHeading
        title="Workspace settings"
        description="Workspace details and access-sensitive changes."
      />
      <div className="aw-settings-layout">
        <nav className="aw-settings-index" aria-label="Settings sections">
          <a href="#workspace-details">General</a>
          {canDeleteWorkspace(workspace.role) && (
            <a href="#workspace-danger">Delete workspace</a>
          )}
        </nav>
        <div className="aw-stack">
          <section id="workspace-details">
            <Panel title="Workspace details">
              <div className="aw-stack">
                <dl className="aw-key-values">
                  <div>
                    <dt>Workspace ID</dt>
                    <dd>{workspace.id}</dd>
                  </div>
                  <div>
                    <dt>Your role</dt>
                    <dd>
                      <Badge value={workspace.role} />
                    </dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>{dateTime(workspace.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Updated</dt>
                    <dd>{dateTime(workspace.updatedAt)}</dd>
                  </div>
                </dl>
                {canAdmin(workspace.role) ? (
                  <form
                    className="aw-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void save.run();
                    }}
                  >
                    <TextField
                      label="Workspace name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={120}
                      required
                    />
                    <ErrorNotice error={save.error} />
                    <div>
                      <Button
                        type="submit"
                        pending={save.pending}
                        disabled={
                          !name.trim() || name.trim() === workspace.name
                        }
                      >
                        Save workspace name
                      </Button>
                    </div>
                  </form>
                ) : (
                  <p className="aw-info">
                    Owners and admins can rename this workspace. Your current
                    access is read-only.
                  </p>
                )}
              </div>
            </Panel>
          </section>
          {canDeleteWorkspace(workspace.role) && (
            <section id="workspace-danger" className="aw-danger-zone">
              <h2>Delete workspace</h2>
              <p>
                Deactivates this workspace and removes members’ access. The app
                does not provide a restore action.
              </p>
              <ConfirmDelete
                name={workspace.name}
                title="Delete this workspace?"
                description="The workspace becomes unavailable to all members, and outstanding invitations stop working. This action has no restore control in the app."
                buttonText="Delete workspace"
                action={() => api.deleteWorkspace(workspace.id)}
                onDone={() => {
                  void cache
                    .cancelQueries({ queryKey: ["workspace", workspace.id] })
                    .then(() =>
                      cache.removeQueries({
                        queryKey: ["workspace", workspace.id],
                      }),
                    );
                  void cache.invalidateQueries({ queryKey: ["workspaces"] });
                  void identity.refresh();
                  notice("Workspace deleted");
                  router.replace("/app");
                }}
              />
            </section>
          )}
        </div>
      </div>
    </>
  );
}

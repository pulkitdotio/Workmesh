"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/frontend/api/client";
import { canEdit, type Member, type Schema } from "@/frontend/api/types";
import {
  dateTime,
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
  Field,
  LoadMore,
  Loading,
  Modal,
  Panel,
} from "./ui";
import { ConfirmDelete, TaskForm, memberName } from "./work-forms";

export function TaskDetail({
  projectId,
  taskId,
  onClose,
}: {
  projectId: string;
  taskId: string;
  onClose: () => void;
}) {
  const { workspace } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const invalidate = useInvalidateWorkspace(workspace.id);
  const notify = useNotice();
  const identity = useIdentity();
  const members = usePaged<Member>(
    ["workspace", workspace.id, "members"],
    (cursor, signal) =>
      api.members(workspace.id, { cursor, limit: 50 }, signal),
  );
  const name = (id: string) => {
    const member = members.items.find((item) => item.userId === id);
    return member?.displayName
      ? memberName(member)
      : id === identity.user.id
        ? "You"
        : `Member ${shortId(id)}`;
  };
  const task = useQuery({
    queryKey: ["workspace", workspace.id, "task", projectId, taskId],
    queryFn: ({ signal }) => api.task(workspace.id, projectId, taskId, signal),
  });
  const value = task.isError ? undefined : task.data?.data;
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={value?.title ?? "Task details"}
      description="Task status, ownership and discussion."
      drawer
      onCloseFocus={() => document.getElementById("workspace-main")?.focus()}
    >
      {task.isPending ? (
        <Loading label="Loading task" />
      ) : !value ? (
        <ErrorNotice
          error={task.error}
          retry={() => {
            void task.refetch();
          }}
        />
      ) : editing && canEdit(workspace.role) ? (
        <TaskForm
          key={value.id}
          projectId={projectId}
          task={value}
          onDone={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="aw-stack">
          <div className="aw-inline-actions">
            <Badge value={value.status} />
            <Badge value={value.priority} />
            {canEdit(workspace.role) && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Edit task
              </Button>
            )}
          </div>
          {value.description && (
            <p className="aw-prose aw-preserve">{value.description}</p>
          )}
          <dl className="aw-key-values">
            <div>
              <dt>Due</dt>
              <dd>{dateTime(value.dueAt)}</dd>
            </div>
            <div>
              <dt>Assignee</dt>
              <dd>
                {value.assigneeId ? name(value.assigneeId) : "Unassigned"}
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{dateTime(value.createdAt)}</dd>
            </div>
            <div>
              <dt>Updated</dt>
              <dd>{dateTime(value.updatedAt)}</dd>
            </div>
            {value.completedAt && (
              <div>
                <dt>Completed</dt>
                <dd>{dateTime(value.completedAt)}</dd>
              </div>
            )}
          </dl>
          {members.hasNextPage && (
            <LoadMore
              count={members.items.length}
              noun="member names"
              hasNextPage
              pending={members.isFetchingNextPage}
              onLoad={() => {
                void members.fetchNextPage();
              }}
              error={members.pageError}
            />
          )}
          {members.isError && (
            <ErrorNotice
              error={members.error}
              compact
              retry={() => {
                void members.refetch();
              }}
            />
          )}
          <TaskComments projectId={projectId} taskId={taskId} name={name} />
          {canEdit(workspace.role) && (
            <div className="aw-danger-zone">
              <h3>Delete task</h3>
              <p>Removes this task, its comments and connected dependencies.</p>
              <ConfirmDelete
                name={value.title}
                title="Delete this task?"
                description="This permanently removes the task and its associated comments and dependencies."
                buttonText="Delete task"
                action={() => api.deleteTask(workspace.id, projectId, taskId)}
                onDone={() => {
                  void invalidate();
                  notify("Task deleted");
                  onClose();
                }}
              />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function TaskComments({
  projectId,
  taskId,
  name,
}: {
  projectId: string;
  taskId: string;
  name: (id: string) => string;
}) {
  const { workspace } = useWorkspace();
  const [body, setBody] = useState("");
  const invalidate = useInvalidateWorkspace(workspace.id);
  const notify = useNotice();
  const comments = usePaged<Schema<"Comment">>(
    ["workspace", workspace.id, "comments", projectId, taskId],
    (cursor, signal) =>
      api.comments(
        workspace.id,
        projectId,
        taskId,
        { cursor, limit: 20 },
        signal,
      ),
  );
  const post = useAction(
    () => api.comment(workspace.id, projectId, taskId, { body: body.trim() }),
    () => {
      setBody("");
      void invalidate();
      notify("Comment added");
    },
  );
  return (
    <Panel title="Discussion">
      <div className="aw-stack">
        {comments.isPending ? (
          <Loading label="Loading comments" />
        ) : comments.isError ? (
          <ErrorNotice
            error={comments.error}
            retry={() => {
              void comments.refetch();
            }}
          />
        ) : !comments.items.length ? (
          <p className="aw-muted">No comments yet.</p>
        ) : (
          <ol className="aw-comments">
            {comments.items.map((comment) => (
              <li key={comment.id}>
                <div className="aw-comment-meta">
                  <span>{name(comment.authorId)}</span>
                  <time dateTime={comment.createdAt}>
                    {dateTime(comment.createdAt)}
                  </time>
                </div>
                <p className="aw-preserve">{comment.body}</p>
              </li>
            ))}
          </ol>
        )}
        {(comments.hasNextPage || comments.items.length > 0) && (
          <LoadMore
            count={comments.items.length}
            noun="comments"
            hasNextPage={comments.hasNextPage}
            pending={comments.isFetchingNextPage}
            onLoad={() => {
              void comments.fetchNextPage();
            }}
            error={comments.pageError}
          />
        )}
        {canEdit(workspace.role) && (
          <form
            className="aw-form"
            onSubmit={(event) => {
              event.preventDefault();
              void post.run();
            }}
          >
            <Field label="Add a comment">
              {(id) => (
                <textarea
                  id={id}
                  className="aw-textarea"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  maxLength={2000}
                  required
                />
              )}
            </Field>
            <ErrorNotice error={post.error} compact />
            <div>
              <Button
                type="submit"
                pending={post.pending}
                disabled={!body.trim()}
              >
                Post comment
              </Button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}

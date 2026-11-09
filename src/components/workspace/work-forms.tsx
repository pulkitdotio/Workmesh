"use client";

import { useState } from "react";
import { TrashIcon, PlusIcon } from "@phosphor-icons/react";
import { api } from "@/frontend/api/client";
import { canEdit, type Member, type Task } from "@/frontend/api/types";
import {
  dateInput,
  label,
  shortId,
  useAction,
  useInvalidateWorkspace,
  usePaged,
} from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import { useNotice } from "./providers";
import { Button, ErrorNotice, Field, LoadMore, Modal, TextField } from "./ui";

export const taskStates = ["todo", "in_progress", "blocked", "done"] as const;
export const taskPriorities = ["low", "medium", "high", "urgent"] as const;
export const memberName = (member: Pick<Member, "displayName" | "userId">) =>
  member.displayName || `Member ${shortId(member.userId)}`;

export function ConfirmDelete({
  name,
  title,
  description,
  action,
  onDone,
  buttonText = "Delete",
}: {
  name: string;
  title: string;
  description: string;
  action: () => Promise<unknown>;
  onDone: () => void;
  buttonText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const remove = useAction(action, () => {
    setOpen(false);
    onDone();
  });
  return (
    <>
      <Button
        variant="danger"
        onClick={() => {
          setConfirmation("");
          remove.clearError();
          setOpen(true);
        }}
      >
        <TrashIcon size={16} aria-hidden="true" />
        {buttonText}
      </Button>
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!remove.pending) setOpen(value);
        }}
        title={title}
        description={description}
      >
        <form
          className="aw-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (confirmation === name) void remove.run();
          }}
        >
          <TextField
            label="Confirmation"
            hint={`Type “${name}” to confirm.`}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="off"
            required
            autoFocus
          />
          <ErrorNotice error={remove.error} compact />
          <div className="aw-form-actions">
            <Button
              variant="secondary"
              disabled={remove.pending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              type="submit"
              pending={remove.pending}
              disabled={confirmation !== name}
            >
              {buttonText}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function TaskForm({
  projectId,
  task,
  onDone,
  onCancel,
}: {
  projectId: string;
  task?: Task;
  onDone: (task: Task) => void;
  onCancel: () => void;
}) {
  const { workspace } = useWorkspace();
  const notify = useNotice();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [status, setStatus] = useState<Task["status"]>(task?.status ?? "todo");
  const [priority, setPriority] = useState<Task["priority"]>(
    task?.priority ?? "medium",
  );
  const [dueAt, setDueAt] = useState(dateInput(task?.dueAt));
  const [assignee, setAssignee] = useState(task?.assigneeId ?? "");
  const members = usePaged<Member>(
    ["workspace", workspace.id, "members"],
    (cursor, signal) =>
      api.members(workspace.id, { cursor, limit: 50 }, signal),
  );
  const save = useAction(
    () => {
      const body = {
        title: title.trim(),
        description: description || null,
        status,
        priority,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        assigneeId: assignee || null,
      };
      return task
        ? api.updateTask(workspace.id, projectId, task.id, body)
        : api.createTask(workspace.id, projectId, body);
    },
    (result) => {
      void invalidate();
      notify(task ? "Task updated" : "Task created");
      onDone(result.data);
    },
  );
  return (
    <form
      className="aw-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save.run();
      }}
    >
      <TextField
        label="Task title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={200}
        required
        autoFocus
      />
      <Field label="Description">
        {(id) => (
          <textarea
            id={id}
            className="aw-textarea"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={4000}
          />
        )}
      </Field>
      <div className="aw-form-row">
        <Field label="Status">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={status}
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
        <Field label="Priority">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={priority}
              onChange={(event) =>
                setPriority(event.target.value as Task["priority"])
              }
            >
              {taskPriorities.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className="aw-form-row">
        <TextField
          label="Due date and time"
          type="datetime-local"
          value={dueAt}
          onChange={(event) => setDueAt(event.target.value)}
          hint="Shown in your local time zone."
        />
        <Field label="Assignee">
          {(id) => (
            <select
              id={id}
              className="aw-select"
              value={assignee}
              onChange={(event) => setAssignee(event.target.value)}
            >
              <option value="">Unassigned</option>
              {assignee &&
                !members.items.some((m) => m.userId === assignee) && (
                  <option value={assignee}>
                    Current assignee · {shortId(assignee)}
                  </option>
                )}
              {members.items.map((member) => (
                <option key={member.id} value={member.userId}>
                  {memberName(member)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {members.isError && (
        <ErrorNotice
          error={members.error}
          retry={() => {
            void members.refetch();
          }}
          compact
        />
      )}
      {members.hasNextPage && (
        <LoadMore
          count={members.items.length}
          noun="members"
          hasNextPage
          pending={members.isFetchingNextPage}
          onLoad={() => {
            void members.fetchNextPage();
          }}
          error={members.pageError}
        />
      )}
      <ErrorNotice error={save.error} />
      <div className="aw-form-actions">
        <Button variant="secondary" disabled={save.pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" pending={save.pending}>
          {task ? "Save task" : "Create task"}
        </Button>
      </div>
    </form>
  );
}

export function CreateTask({ projectId }: { projectId: string }) {
  const { workspace } = useWorkspace();
  const [open, setOpen] = useState(false);
  if (!canEdit(workspace.role)) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon size={18} aria-hidden="true" />
        Create task
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Create task"
        description="Define the work, its owner and when it is due."
      >
        {open && (
          <TaskForm
            projectId={projectId}
            onDone={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        )}
      </Modal>
    </>
  );
}

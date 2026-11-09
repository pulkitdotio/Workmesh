"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@phosphor-icons/react";
import { api } from "@/frontend/api/client";
import { canEdit, type Project } from "@/frontend/api/types";
import { label, useAction, useInvalidateWorkspace } from "@/frontend/hooks";
import { useWorkspace } from "./shell";
import { useNotice } from "./providers";
import { Button, ErrorNotice, Field, Modal, TextField } from "./ui";

export function ProjectEditor({
  project,
  onClose,
}: {
  project?: Project;
  onClose?: () => void;
}) {
  const { workspace, base } = useWorkspace();
  const router = useRouter();
  const invalidate = useInvalidateWorkspace(workspace.id);
  const notify = useNotice();
  const [open, setOpen] = useState(!!project);
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [status, setStatus] = useState<Project["status"]>(
    project?.status ?? "planned",
  );
  const save = useAction(
    () =>
      project
        ? api.updateProject(workspace.id, project.id, {
            name: name.trim(),
            description: description.trim() || null,
            status,
          })
        : api.createProject(workspace.id, {
            name: name.trim(),
            description: description.trim() || null,
            status,
          }),
    (result) => {
      void invalidate();
      notify(project ? "Project updated" : "Project created");
      setOpen(false);
      onClose?.();
      if (!project) router.push(`${base}/projects/${result.data.id}`);
    },
  );
  if (!canEdit(workspace.role)) return null;
  return (
    <>
      {!project && (
        <Button onClick={() => setOpen(true)}>
          <PlusIcon size={18} aria-hidden="true" />
          Create project
        </Button>
      )}
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!save.pending) {
            setOpen(value);
            if (!value) onClose?.();
          }
        }}
        title={project ? "Edit project" : "Create project"}
        description="Give your team a clear place to organize tasks and dependencies."
      >
        <form
          className="aw-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save.run();
          }}
        >
          <TextField
            label="Project name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={160}
            required
            autoFocus
          />
          <Field label="Description">
            {(id, described) => (
              <textarea
                id={id}
                aria-describedby={described}
                className="aw-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={4000}
              />
            )}
          </Field>
          <Field label="Status">
            {(id) => (
              <select
                id={id}
                className="aw-select"
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as Project["status"])
                }
              >
                {(["planned", "active", "on_hold", "completed"] as const).map(
                  (value) => (
                    <option key={value} value={value}>
                      {label(value)}
                    </option>
                  ),
                )}
              </select>
            )}
          </Field>
          <ErrorNotice error={save.error} compact />
          <div className="aw-form-actions">
            <Button
              variant="secondary"
              disabled={save.pending}
              onClick={() => {
                setOpen(false);
                onClose?.();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" pending={save.pending}>
              {project ? "Save project" : "Create project"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

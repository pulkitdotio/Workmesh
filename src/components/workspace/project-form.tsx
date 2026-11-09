"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@phosphor-icons/react";
import { api } from "@/frontend/api/client";
import { ClientError } from "@/frontend/api/errors";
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
  const [baseline, setBaseline] = useState(project?.updatedAt);
  const changed = !!project && project.updatedAt !== baseline;
  const [status, setStatus] = useState<Project["status"]>(
    project?.status ?? "planned",
  );
  const save = useAction(
    async () => {
      try {
        if (project) {
          const current = (await api.project(workspace.id, project.id)).data;
          if (current.updatedAt !== baseline)
            throw new ClientError(
              "RECORD_CHANGED",
              "This project changed. Your draft was kept. Review the current saved values before saving.",
              409,
            );
        }
        return await (project
          ? api.updateProject(workspace.id, project.id, {
              name: name.trim(),
              description: description.trim() || null,
              status,
            })
          : api.createProject(workspace.id, {
              name: name.trim(),
              description: description.trim() || null,
              status,
            }));
      } finally {
        void invalidate();
      }
    },
    (result) => {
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
            if (!changed) void save.run();
          }}
        >
          {changed && project && (
            <div className="aw-info aw-warning" role="alert">
              <p>
                This project changed while you were editing. Your draft is
                retained.
              </p>
              <details className="aw-details">
                <summary>Current saved values</summary>
                <p className="aw-preserve">
                  {project.name}
                  {"\n"}
                  {project.description}
                  {"\n"}
                  {label(project.status)}
                </p>
              </details>
              <div className="aw-inline-actions">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setName(project.name);
                    setDescription(project.description ?? "");
                    setStatus(project.status);
                    setBaseline(project.updatedAt);
                    save.clearError();
                  }}
                >
                  Load current values
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setBaseline(project.updatedAt);
                    save.clearError();
                  }}
                >
                  Keep my draft
                </Button>
              </div>
            </div>
          )}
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
            <Button
              type="submit"
              pending={save.pending}
              disabled={changed || !name.trim()}
            >
              {project ? "Save project" : "Create project"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

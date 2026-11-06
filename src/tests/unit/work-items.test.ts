import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient } from "pg";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import * as schema from "@/lib/db/schema";
import {
  createProjectSchema,
  updateProjectSchema,
  projectListSchema,
} from "@/modules/projects/schemas";
import {
  createTaskSchema,
  updateTaskSchema,
  taskListSchema,
} from "@/modules/tasks/schemas";
import { createCommentSchema } from "@/modules/comments/schemas";
import { completionChange, taskUpdateAudits } from "@/modules/tasks/lifecycle";
import { changedFields } from "@/lib/db/changes";
import {
  encodeTimeCursor,
  queryInput,
  timeCursorSchema,
  timePageSchema,
} from "@/lib/api/cursor";
import { buildAuditEvent } from "@/modules/audit/repository";
import { authorizeWorkspace } from "@/lib/security/workspace";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectRepository } from "@/modules/projects/repository";
import { TaskRepository } from "@/modules/tasks/repository";
import { ProjectService } from "@/modules/projects/service";
import { TaskService } from "@/modules/tasks/service";
import { ApiError } from "@/lib/api/errors";

const userId = "11111111-1111-4111-8111-111111111111",
  workspaceId = "22222222-2222-4222-8222-222222222222",
  projectId = "33333333-3333-4333-8333-333333333333",
  taskId = "44444444-4444-4444-8444-444444444444";
const actor = { userId, method: "bearer" } as AuthenticatedActor;

describe("work item validation, lifecycle and safe audit values (offline)", () => {
  it("rejects PostgreSQL-incompatible NUL characters before a database write", () => {
    const nul = String.fromCharCode(0);
    expect(createProjectSchema.safeParse({ name: nul }).success).toBe(false);
    expect(updateProjectSchema.safeParse({ description: nul }).success).toBe(
      false,
    );
    expect(createTaskSchema.safeParse({ title: nul }).success).toBe(false);
    expect(updateTaskSchema.safeParse({ description: nul }).success).toBe(
      false,
    );
    expect(createCommentSchema.safeParse({ body: nul }).success).toBe(false);
  });
  it("applies creation defaults while preserving omission and explicit null in patches", () => {
    expect(createProjectSchema.parse({ name: " Team " })).toEqual({
      name: "Team",
      description: null,
      status: "planned",
    });
    expect(createTaskSchema.parse({ title: " Task " })).toEqual({
      title: "Task",
      description: null,
      status: "todo",
      priority: "medium",
      dueAt: null,
      assigneeId: null,
    });
    expect(updateProjectSchema.parse({ name: "Rename" })).toEqual({
      name: "Rename",
    });
    expect(updateTaskSchema.parse({ title: "Rename" })).toEqual({
      title: "Rename",
    });
    expect(
      updateTaskSchema.parse({
        description: null,
        dueAt: null,
        assigneeId: null,
      }),
    ).toEqual({ description: null, dueAt: null, assigneeId: null });
    expect(updateProjectSchema.safeParse({}).success).toBe(false);
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
  });
  it.each([
    { name: " " },
    { name: "x".repeat(161) },
    { name: "P", status: "done" },
    { name: "P", description: "x".repeat(4001) },
    { name: "P", createdBy: userId },
    { name: "P", workspaceId },
  ])("rejects invalid/forged project data %#", (input) => {
    expect(createProjectSchema.safeParse(input).success).toBe(false);
  });
  it.each([
    { title: " " },
    { title: "x".repeat(201) },
    { title: "T", status: "completed" },
    { title: "T", priority: "critical" },
    { title: "T", description: "x".repeat(4001) },
    { title: "T", dueAt: "2026-02-30T12:00:00Z" },
    { title: "T", dueAt: "2026-12-01T12:00:00" },
    { title: "T", assigneeId: "invalid" },
    { title: "T", createdBy: userId },
    { title: "T", completedAt: "2026-12-01T00:00:00Z" },
    { title: "T", projectId },
  ])("rejects invalid/forged task data %#", (input) => {
    expect(createTaskSchema.safeParse(input).success).toBe(false);
  });
  it("accepts ISO-offset instants and rejects nonstring dates and forged comment authors", () => {
    expect(
      createTaskSchema
        .parse({ title: "T", dueAt: "2026-12-15T17:30:00+05:30" })
        .dueAt?.toISOString(),
    ).toBe("2026-12-15T12:00:00.000Z");
    expect(createTaskSchema.safeParse({ title: "T", dueAt: 100 }).success).toBe(
      false,
    );
    for (const input of [
      { body: " " },
      { body: "x".repeat(2001) },
      { body: "ok", authorId: userId },
    ])
      expect(createCommentSchema.safeParse(input).success).toBe(false);
    expect(createCommentSchema.parse({ body: " hello " })).toEqual({
      body: "hello",
    });
  });
  const states = ["todo", "in_progress", "blocked", "done"] as const;
  it.each(
    states.flatMap((before) => states.map((after) => [before, after] as const)),
  )("handles completion %s → %s", (before, after) => {
    expect(completionChange(before, after)).toBe(
      before === after
        ? "preserve"
        : after === "done"
          ? "set"
          : before === "done"
            ? "clear"
            : "preserve",
    );
  });
  it("preserves completion time for unrelated edits and constructs metadata without content bodies", () => {
    const before = {
      status: "done",
      assigneeId: userId,
      title: "old",
      description: "private content",
      dueAt: new Date("2026-12-01T12:00:00Z"),
    };
    expect(completionChange("done")).toBe("preserve");
    expect(
      changedFields(before, { dueAt: new Date("2026-12-01T12:00:00Z") }),
    ).toEqual([]);
    const events = taskUpdateAudits(before, {
      status: "todo",
      assigneeId: null,
      description: "new private content",
    });
    expect(events.map((event) => event.action)).toEqual([
      "task.updated",
      "task.status_changed",
      "task.assigned",
    ]);
    expect(JSON.stringify(events)).not.toContain("private content");
    expect(taskUpdateAudits(before, { status: "done" })).toEqual([]);
  });
  it("validates filters, bounded pages and duplicate/unknown query arguments", () => {
    expect(
      taskListSchema.parse({
        status: "blocked",
        priority: "urgent",
        assigneeId: "unassigned",
        limit: "5",
      }),
    ).toEqual({
      status: "blocked",
      priority: "urgent",
      assigneeId: "unassigned",
      limit: 5,
    });
    for (const input of [
      { limit: 51 },
      { cursor: "bad" },
      { status: "invalid" },
      { priority: "invalid" },
      { assigneeId: "other" },
      { workspaceId },
    ])
      expect(taskListSchema.safeParse(input).success).toBe(false);
    expect(projectListSchema.safeParse({ status: "done" }).success).toBe(false);
    expect(() =>
      queryInput(new Request("http://localhost?limit=1&limit=2")),
    ).toThrow(ApiError);
    expect(() =>
      queryInput(new Request("http://localhost?status=todo")),
    ).not.toThrow();
  });
  it("round-trips full-precision cursors and rejects malformed or noncanonical values", () => {
    const cursor = { id: taskId, createdAt: "2026-11-06T07:00:00.123456Z" };
    const encoded = encodeTimeCursor(cursor);
    expect(timeCursorSchema.parse(encoded)).toEqual(cursor);
    expect(timePageSchema.parse({ cursor: encoded })).toEqual({
      limit: 20,
      cursor,
    });
    for (const value of [
      "bad",
      encoded + "=",
      "A".repeat(161),
      encodeTimeCursor({ ...cursor, createdAt: "2026-02-30T00:00:00.000000Z" }),
    ])
      expect(timeCursorSchema.safeParse(value).success).toBe(false);
  });
  it("binds audit attribution and repository query scope to the verified actor", async () => {
    const scope = await authorizeWorkspace(
      actor,
      workspaceId,
      "write",
      async () => ({ role: "member" }),
    );
    expect(
      buildAuditEvent(scope, "project.created", "project", projectId, {
        status: "planned",
      }),
    ).toMatchObject({
      workspaceId,
      actorUserId: userId,
      actorType: "user",
      entityId: projectId,
    });
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const db = drizzle({ query } as unknown as PoolClient, { schema });
    await new ProjectRepository(db).list(scope, { limit: 1 });
    expect(query.mock.calls[0]![1]).toEqual([workspaceId, 2]);
    await expect(
      new TaskRepository(db).get(scope, projectId, taskId),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(query.mock.calls[1]![1]).toEqual([workspaceId, projectId, taskId]);
  });
  it("rejects malformed identifiers before invoking transaction callbacks", () => {
    const workspace = {
      withWorkspace: vi.fn(),
    } as unknown as WorkspaceRepository;
    const projects = new ProjectService(workspace),
      tasks = new TaskService(workspace);
    expect(() => projects.get(actor, workspaceId, "bad")).toThrow();
    expect(() =>
      tasks.update(actor, workspaceId, projectId, "bad", { title: "T" }),
    ).toThrow();
    expect(workspace.withWorkspace).not.toHaveBeenCalled();
  });
  it("rejects nonmember assignment after authorization and before task insertion", async () => {
    const scope = await authorizeWorkspace(
      actor,
      workspaceId,
      "write",
      async () => ({ role: "member" }),
    );
    const create = vi.spyOn(TaskRepository.prototype, "create");
    vi.spyOn(ProjectRepository.prototype, "get").mockResolvedValue({
      id: projectId,
    } as Awaited<ReturnType<ProjectRepository["get"]>>);
    const membership = vi.fn().mockResolvedValue(null);
    const workspace = {
      withWorkspace: async (
        _a: unknown,
        _w: unknown,
        _p: unknown,
        operation: (repository: unknown, scope: unknown) => Promise<unknown>,
      ) => operation({ membership, db: {} }, scope),
    } as unknown as WorkspaceRepository;
    await expect(
      new TaskService(workspace).create(actor, workspaceId, projectId, {
        title: "T",
        assigneeId: userId,
      }),
    ).rejects.toMatchObject({ code: "INVALID_ASSIGNEE" });
    expect(membership).toHaveBeenCalledWith(userId, workspaceId);
    expect(create).not.toHaveBeenCalled();
  });
  it.each(["owner", "admin", "member", "viewer"])(
    "validates the work-item write matrix for %s",
    async (role) => {
      const checkedRole = z
        .enum(["owner", "admin", "member", "viewer"])
        .parse(role);
      const allowed = authorizeWorkspace(
        actor,
        workspaceId,
        "write",
        async () => ({ role: checkedRole }),
      );
      if (role === "viewer")
        await expect(allowed).rejects.toMatchObject({ code: "FORBIDDEN" });
      else await expect(allowed).resolves.toMatchObject({ role });
    },
  );
});

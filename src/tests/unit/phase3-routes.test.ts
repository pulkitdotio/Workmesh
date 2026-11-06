import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/lib/auth/server";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { projectService } from "@/modules/projects/runtime";
import { taskService } from "@/modules/tasks/runtime";
import { commentService } from "@/modules/comments/runtime";
import { auditService } from "@/modules/audit/runtime";
import {
  GET as projects,
  POST as projectCreate,
} from "../../../app/api/workspaces/[workspaceId]/projects/route";
import {
  GET as projectGet,
  PATCH as projectUpdate,
  DELETE as projectDelete,
} from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/route";
import {
  GET as tasks,
  POST as taskCreate,
} from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/tasks/route";
import {
  GET as taskGet,
  PATCH as taskUpdate,
  DELETE as taskDelete,
} from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/tasks/[taskId]/route";
import {
  GET as comments,
  POST as commentCreate,
} from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/tasks/[taskId]/comments/route";
import { GET as audits } from "../../../app/api/workspaces/[workspaceId]/audit-events/route";

vi.mock("@/lib/auth/server", () => ({ authenticate: vi.fn() }));
vi.mock("@/modules/projects/runtime", () => ({ projectService: vi.fn() }));
vi.mock("@/modules/tasks/runtime", () => ({ taskService: vi.fn() }));
vi.mock("@/modules/comments/runtime", () => ({ commentService: vi.fn() }));
vi.mock("@/modules/audit/runtime", () => ({ auditService: vi.fn() }));
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const ids = {
  workspaceId: "22222222-2222-4222-8222-222222222222",
  projectId: "33333333-3333-4333-8333-333333333333",
  taskId: "44444444-4444-4444-8444-444444444444",
};
const context = { params: Promise.resolve(ids) };
const routes = [
  ["GET", projects],
  ["POST", projectCreate],
  ["GET", projectGet],
  ["PATCH", projectUpdate],
  ["DELETE", projectDelete],
  ["GET", tasks],
  ["POST", taskCreate],
  ["GET", taskGet],
  ["PATCH", taskUpdate],
  ["DELETE", taskDelete],
  ["GET", comments],
  ["POST", commentCreate],
  ["GET", audits],
] as const;
beforeEach(() => {
  vi.mocked(authenticate).mockResolvedValue(actor);
});
describe("Phase 3 authenticated HTTP contracts (mocked service boundaries)", () => {
  it.each(routes)(
    "requires verified identity on %s route %#",
    async (method, handler) => {
      vi.mocked(authenticate).mockRejectedValue(
        new ApiError("UNAUTHENTICATED"),
      );
      const response = await handler(
        new Request("http://localhost/api/test", { method }),
        context,
      );
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      for (const runtime of [
        projectService,
        taskService,
        commentService,
        auditService,
      ])
        expect(runtime).not.toHaveBeenCalled();
    },
  );
  it.each(routes.filter(([method]) => method !== "GET"))(
    "rejects cross-origin cookie mutation on %s route %#",
    async (method, handler) => {
      vi.mocked(authenticate).mockResolvedValue({
        ...actor,
        method: "cookie",
      } as AuthenticatedActor);
      const response = await handler(
        new Request("http://localhost/api/test", {
          method,
          headers: { Origin: "https://unrelated.example" },
        }),
        context,
      );
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe("FORBIDDEN");
      for (const runtime of [
        projectService,
        taskService,
        commentService,
        auditService,
      ])
        expect(runtime).not.toHaveBeenCalled();
    },
  );
  it("returns a flat list envelope and forwards filters without accepting duplicate arguments", async () => {
    const page = { data: [], pagination: { limit: 20, nextCursor: null } };
    const list = vi.fn().mockResolvedValue(page);
    vi.mocked(taskService).mockResolvedValue({ list } as unknown as Awaited<
      ReturnType<typeof taskService>
    >);
    const response = await tasks(
      new Request("http://localhost/api/test?status=todo&priority=high"),
      context,
    );
    expect(await response.json()).toEqual(page);
    expect(list).toHaveBeenCalledWith(actor, ids.workspaceId, ids.projectId, {
      status: "todo",
      priority: "high",
    });
    const duplicate = await tasks(
      new Request("http://localhost/api/test?limit=1&limit=2"),
      context,
    );
    expect(duplicate.status).toBe(400);
    expect((await duplicate.json()).error.code).toBe("INVALID_REQUEST");
    expect(list).toHaveBeenCalledTimes(1);
  });
  it("allows bounded descriptions above the older 2KiB limit and rejects oversized streams", async () => {
    const create = vi.fn().mockResolvedValue({ id: ids.projectId });
    vi.mocked(projectService).mockResolvedValue({
      create,
    } as unknown as Awaited<ReturnType<typeof projectService>>);
    const request = (body: object) =>
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const response = await projectCreate(
      request({ name: "P", description: "x".repeat(4000) }),
      context,
    );
    expect(response.status).toBe(201);
    const excessive = await projectCreate(
      request({ name: "P", description: "x".repeat(32768) }),
      context,
    );
    expect(excessive.status).toBe(413);
    expect((await excessive.json()).error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("serializes safe service errors without exposing SQL or content", async () => {
    vi.mocked(auditService).mockRejectedValue(
      new Error("private SQL / body / token"),
    );
    const response = await audits(
      new Request("http://localhost/api/test"),
      context,
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("private");
  });
});

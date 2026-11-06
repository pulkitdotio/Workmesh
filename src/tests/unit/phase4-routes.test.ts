import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/lib/auth/server";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { dependencyService } from "@/modules/dependency-graph/runtime";
import {
  GET as list,
  POST as create,
} from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/dependencies/route";
import { DELETE as remove } from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/dependencies/[dependencyId]/route";
import { GET as risks } from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/risks/route";
vi.mock("@/lib/auth/server", () => ({ authenticate: vi.fn() }));
vi.mock("@/modules/dependency-graph/runtime", () => ({
  dependencyService: vi.fn(),
}));
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const ids = {
  workspaceId: "22222222-2222-4222-8222-222222222222",
  projectId: "33333333-3333-4333-8333-333333333333",
  dependencyId: "44444444-4444-4444-8444-444444444444",
};
const context = { params: Promise.resolve(ids) },
  routes = [
    ["GET", list],
    ["POST", create],
    ["DELETE", remove],
    ["GET", risks],
  ] as const;
beforeEach(() => {
  vi.mocked(authenticate).mockResolvedValue(actor);
});
describe("Phase4 HTTP contracts (mocked service boundary)", () => {
  it.each(routes)(
    "requires verified identity for %s %#",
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
      expect(dependencyService).not.toHaveBeenCalled();
    },
  );
  it.each(routes.filter(([method]) => method !== "GET"))(
    "rejects cross-origin cookie %s %#",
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
      expect(dependencyService).not.toHaveBeenCalled();
    },
  );
  it("forwards bounded list input and serializes the flat page envelope", async () => {
    const page = { data: [], pagination: { limit: 1, nextCursor: null } },
      fn = vi.fn().mockResolvedValue(page);
    vi.mocked(dependencyService).mockResolvedValue({
      list: fn,
    } as unknown as Awaited<ReturnType<typeof dependencyService>>);
    const response = await list(
      new Request("http://localhost/api/test?limit=1"),
      context,
    );
    expect(await response.json()).toEqual(page);
    expect(fn).toHaveBeenCalledWith(actor, ids.workspaceId, ids.projectId, {
      limit: "1",
    });
  });
  it.each([list, risks])(
    "rejects duplicate query parameters %#",
    async (handler) => {
      vi.mocked(dependencyService).mockResolvedValue(
        {} as Awaited<ReturnType<typeof dependencyService>>,
      );
      const response = await handler(
        new Request("http://localhost/api/test?limit=1&limit=2"),
        context,
      );
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("INVALID_REQUEST");
    },
  );
  it("returns 201 with verified actor and nested scope for creation", async () => {
    const body = {
        prerequisiteTaskId: ids.dependencyId,
        dependentTaskId: ids.projectId,
      },
      fn = vi.fn().mockResolvedValue({ id: ids.dependencyId });
    vi.mocked(dependencyService).mockResolvedValue({
      create: fn,
    } as unknown as Awaited<ReturnType<typeof dependencyService>>);
    const response = await create(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      context,
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: { id: ids.dependencyId } });
    expect(fn).toHaveBeenCalledWith(
      actor,
      ids.workspaceId,
      ids.projectId,
      body,
    );
  });
  it("bounds dependency payload bytes before invoking the service", async () => {
    const fn = vi.fn();
    vi.mocked(dependencyService).mockResolvedValue({
      create: fn,
    } as unknown as Awaited<ReturnType<typeof dependencyService>>);
    const response = await create(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ large: "x".repeat(2048) }),
      }),
      context,
    );
    expect(response.status).toBe(413);
    expect(fn).not.toHaveBeenCalled();
  });
  it("forwards scoped deletion and returns its safe response", async () => {
    const fn = vi
      .fn()
      .mockResolvedValue({ id: ids.dependencyId, deleted: true });
    vi.mocked(dependencyService).mockResolvedValue({
      remove: fn,
    } as unknown as Awaited<ReturnType<typeof dependencyService>>);
    const response = await remove(
      new Request("http://localhost/api/test", { method: "DELETE" }),
      context,
    );
    expect(await response.json()).toEqual({
      data: { id: ids.dependencyId, deleted: true },
    });
    expect(fn).toHaveBeenCalledWith(
      actor,
      ids.workspaceId,
      ids.projectId,
      ids.dependencyId,
    );
  });
  it("returns risk facts and safe conflicts without internal error details", async () => {
    const fn = vi
      .fn()
      .mockResolvedValue({ projectId: ids.projectId, downstreamImpact: [] });
    vi.mocked(dependencyService).mockResolvedValue({
      risks: fn,
    } as unknown as Awaited<ReturnType<typeof dependencyService>>);
    const response = await risks(
      new Request("http://localhost/api/test"),
      context,
    );
    expect(await response.json()).toEqual({
      data: { projectId: ids.projectId, downstreamImpact: [] },
    });
    expect(fn).toHaveBeenCalledWith(actor, ids.workspaceId, ids.projectId, {});
    fn.mockRejectedValue(new ApiError("GRAPH_LIMIT_EXCEEDED"));
    const failure = await risks(
      new Request("http://localhost/api/test"),
      context,
    );
    expect(failure.status).toBe(422);
    expect((await failure.json()).error.code).toBe("GRAPH_LIMIT_EXCEEDED");
  });
});

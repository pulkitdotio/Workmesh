import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/lib/auth/server";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { proposalService } from "@/modules/ai/runtime";
import { approvalState } from "@/modules/ai/service";
import { resourceMapSchema } from "@/modules/ai/schemas";
import { hasPermission } from "@/lib/security/workspace";
import {
  GET as list,
  POST as generate,
} from "../../../app/api/workspaces/[workspaceId]/ai/plan-proposals/route";
import { GET as get } from "../../../app/api/workspaces/[workspaceId]/ai/plan-proposals/[proposalId]/route";
import { POST as approve } from "../../../app/api/workspaces/[workspaceId]/ai/plan-proposals/[proposalId]/approve/route";
import { POST as reject } from "../../../app/api/workspaces/[workspaceId]/ai/plan-proposals/[proposalId]/reject/route";
vi.mock("@/lib/auth/server", () => ({ authenticate: vi.fn() }));
vi.mock("@/modules/ai/runtime", () => ({ proposalService: vi.fn() }));
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const ids = {
    workspaceId: "22222222-2222-4222-8222-222222222222",
    proposalId: "33333333-3333-4333-8333-333333333333",
  },
  context = { params: Promise.resolve(ids) },
  routes = [
    ["GET", list],
    ["POST", generate],
    ["GET", get],
    ["POST", approve],
    ["POST", reject],
  ] as const;
beforeEach(() => {
  vi.mocked(authenticate).mockResolvedValue(actor);
});
describe("proposal HTTP contracts (mocked service boundary)", () => {
  it.each(routes)(
    "requires verified identity on %s %#",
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
      expect(proposalService).not.toHaveBeenCalled();
    },
  );
  it.each(routes.filter(([method]) => method !== "GET"))(
    "protects cookie mutation %s %#",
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
      expect(proposalService).not.toHaveBeenCalled();
    },
  );
  it("forwards generation body with verified actor and returns only a pending proposal envelope", async () => {
    const fn = vi.fn().mockResolvedValue({
      id: ids.proposalId,
      status: "pending",
      provider: "mock",
    });
    vi.mocked(proposalService).mockResolvedValue({
      generate: fn,
    } as unknown as Awaited<ReturnType<typeof proposalService>>);
    const body = { brief: "Synthetic brief", targetProjectId: null },
      response = await generate(
        new Request("http://localhost/api/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        context,
      );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      data: { id: ids.proposalId, status: "pending", provider: "mock" },
    });
    expect(fn).toHaveBeenCalledWith(
      actor,
      ids.workspaceId,
      body,
      expect.any(Function),
    );
    expect(authenticate).toHaveBeenCalledWith(expect.any(Request), {
      liveSession: true,
    });
  });
  it("uses a flat metadata page envelope and forwards status filters", async () => {
    const page = { data: [], pagination: { limit: 20, nextCursor: null } },
      fn = vi.fn().mockResolvedValue(page);
    vi.mocked(proposalService).mockResolvedValue({
      list: fn,
    } as unknown as Awaited<ReturnType<typeof proposalService>>);
    const response = await list(
      new Request("http://localhost/api/test?status=pending"),
      context,
    );
    expect(await response.json()).toEqual(page);
    expect(fn).toHaveBeenCalledWith(actor, ids.workspaceId, {
      status: "pending",
    });
  });
  it("forwards exact nested proposal scope", async () => {
    const fn = vi.fn().mockResolvedValue({ id: ids.proposalId });
    vi.mocked(proposalService).mockResolvedValue({
      get: fn,
    } as unknown as Awaited<ReturnType<typeof proposalService>>);
    await get(new Request("http://localhost/api/test"), context);
    expect(fn).toHaveBeenCalledWith(actor, ids.workspaceId, ids.proposalId);
  });
  it.each([
    [approve, "approve"],
    [reject, "reject"],
  ] as const)(
    "forwards an explicit human decision with empty JSON %#",
    async (handler, method) => {
      const fn = vi.fn().mockResolvedValue({ proposalId: ids.proposalId });
      vi.mocked(proposalService).mockResolvedValue({
        [method]: fn,
      } as unknown as Awaited<ReturnType<typeof proposalService>>);
      const response = await handler(
        new Request("http://localhost/api/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
        context,
      );
      expect(response.status).toBe(200);
      expect(fn).toHaveBeenCalledWith(actor, ids.workspaceId, ids.proposalId);
    },
  );
  it.each([approve, reject])(
    "rejects decision mutation/actor payloads before service calls %#",
    async (handler) => {
      const response = await handler(
        new Request("http://localhost/api/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ actorId: actor.userId, status: "approved" }),
        }),
        context,
      );
      expect(response.status).toBe(400);
      expect(proposalService).not.toHaveBeenCalled();
    },
  );
  it("rejects duplicate list parameters", async () => {
    vi.mocked(proposalService).mockResolvedValue(
      {} as Awaited<ReturnType<typeof proposalService>>,
    );
    const response = await list(
      new Request("http://localhost/api/test?status=pending&status=approved"),
      context,
    );
    expect(response.status).toBe(400);
  });
  it("bounds actual generation bytes", async () => {
    vi.mocked(proposalService).mockResolvedValue(
      {} as Awaited<ReturnType<typeof proposalService>>,
    );
    const response = await generate(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief: "x".repeat(32768) }),
      }),
      context,
    );
    expect(response.status).toBe(413);
  });
  it("redacts provider errors through the ordinary API envelope", async () => {
    vi.mocked(proposalService).mockRejectedValue(
      new ApiError("AI_QUOTA_EXCEEDED"),
    );
    const response = await generate(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: '{"brief":"Synthetic"}',
      }),
      context,
    );
    expect(response.status).toBe(429);
    const payload = await response.json();
    expect(payload.error.code).toBe("AI_QUOTA_EXCEEDED");
    expect(payload.error.details).toBeNull();
  });
});
describe("approval state and mapping invariants (pure)", () => {
  it.each([
    ["pending", "apply"],
    ["approved", "repeat"],
  ] as const)("handles %s", (status, expected) =>
    expect(approvalState(status)).toBe(expected),
  );
  it.each(["rejected", "failed", "unknown"])(
    "rejects terminal/invalid %s",
    (status) => expect(() => approvalState(status)).toThrowError(ApiError),
  );
  it.each([
    ["owner", true],
    ["admin", true],
    ["member", false],
    ["viewer", false],
  ] as const)("limits AI permissions for %s", (role, allowed) =>
    expect(hasPermission(role, "approve_ai")).toBe(allowed),
  );
  it("validates bounded, unique generated UUID mappings", () => {
    const good = {
      projectId: ids.proposalId,
      taskIds: { t1: actor.userId },
      dependencyIds: [],
    };
    expect(resourceMapSchema.safeParse(good).success).toBe(true);
    expect(resourceMapSchema.safeParse({ ...good, taskIds: {} }).success).toBe(
      false,
    );
    expect(
      resourceMapSchema.safeParse({
        ...good,
        taskIds: { t1: actor.userId, t2: actor.userId },
      }).success,
    ).toBe(false);
    expect(
      resourceMapSchema.safeParse({ ...good, taskIds: { t1: "t1" } }).success,
    ).toBe(false);
  });
});

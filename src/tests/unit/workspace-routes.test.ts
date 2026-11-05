import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/lib/auth/server";
import { workspaceService } from "@/modules/workspaces/runtime";
import { ApiError } from "@/lib/api/errors";
import { WorkspaceService } from "@/modules/workspaces/service";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { GET as list, POST } from "../../../app/api/workspaces/route";
import { GET as me } from "../../../app/api/me/route";

vi.mock("@/lib/auth/server", () => ({ authenticate: vi.fn() }));
vi.mock("@/modules/workspaces/runtime", () => ({ workspaceService: vi.fn() }));
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const row = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Team",
  role: "owner",
};
const repository = { list: vi.fn(), create: vi.fn(), profile: vi.fn() };
beforeEach(() => {
  vi.mocked(authenticate).mockResolvedValue(actor);
  repository.list.mockResolvedValue({
    data: [row],
    pagination: { limit: 20, nextCursor: null },
  });
  repository.create.mockResolvedValue(row);
  repository.profile.mockResolvedValue({
    userId: actor.userId,
    displayName: null,
  });
  vi.mocked(workspaceService).mockResolvedValue(
    new WorkspaceService(repository as unknown as WorkspaceRepository),
  );
});
describe("authenticated API contracts (mocked boundaries)", () => {
  it.each([me, list, POST])(
    "rejects authentication before touching the database (%#)",
    async (handler) => {
      vi.mocked(authenticate).mockRejectedValue(
        new ApiError("UNAUTHENTICATED"),
      );
      const response = await handler(
        new Request("http://localhost/api/workspaces"),
      );
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
      expect(workspaceService).not.toHaveBeenCalled();
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    },
  );
  it("returns a flat list envelope with bounded pagination", async () => {
    const response = await list(
      new Request("http://localhost/api/workspaces?limit=20"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: [row],
      pagination: { limit: 20, nextCursor: null },
    });
    expect(repository.list).toHaveBeenCalledWith(actor, { limit: 20 });
  });
  it("returns HTTP 201 and binds creator to the verified actor", async () => {
    const response = await POST(
      new Request("http://localhost/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"name":" Team "}',
      }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: row });
    expect(repository.create).toHaveBeenCalledWith(actor, "Team");
  });
  it("rejects forged payload identity and malformed JSON", async () => {
    for (const body of ['{"name":"Team","userId":"forged"}', "{"]) {
      const response = await POST(
        new Request("http://localhost/api/workspaces", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        }),
      );
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("INVALID_REQUEST");
    }
    expect(repository.create).not.toHaveBeenCalled();
  });
  it("only exposes the public profile and accessible workspace identifiers", async () => {
    const response = await me(new Request("http://localhost/api/me"));
    expect(await response.json()).toEqual({
      data: {
        id: actor.userId,
        profile: { displayName: null },
        workspaces: [{ id: row.id, role: row.role }],
        pagination: { limit: 20, nextCursor: null },
      },
    });
  });
  it("returns safe service-unavailable errors", async () => {
    repository.create.mockRejectedValue({
      cause: { code: "ECONNREFUSED", message: "private connection URI" },
    });
    const response = await POST(
      new Request("http://localhost/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"name":"Team"}',
      }),
    );
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(JSON.stringify(body)).not.toContain("private connection URI");
  });
});

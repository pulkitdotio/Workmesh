import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/lib/auth/server";
import { groundedService } from "@/modules/grounded/runtime";
import { ApiError } from "@/lib/api/errors";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { POST as summary } from "../../../app/api/workspaces/[workspaceId]/projects/[projectId]/ai-summary/route";
import { POST as ask } from "../../../app/api/workspaces/[workspaceId]/ai/ask/route";
vi.mock("@/lib/auth/server", () => ({ authenticate: vi.fn() }));
vi.mock("@/modules/grounded/runtime", () => ({ groundedService: vi.fn() }));
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const context = {
  params: Promise.resolve({
    workspaceId: "22222222-2222-4222-8222-222222222222",
    projectId: "33333333-3333-4333-8333-333333333333",
  }),
};
beforeEach(() => {
  vi.mocked(authenticate).mockReset().mockResolvedValue(actor);
});
describe("new AI route boundaries (services/Auth mocked)", () => {
  it.each([summary, ask])(
    "requires verified authentication and returns safe uncached errors",
    async (handler) => {
      vi.mocked(authenticate).mockRejectedValue(
        new ApiError("UNAUTHENTICATED"),
      );
      const response = await handler(
        new Request("http://localhost/api/test", { method: "POST" }),
        context,
      );
      expect(response.status).toBe(401);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    },
  );
  it.each([summary, ask])(
    "denies foreign-origin cookie POST before service invocation",
    async (handler) => {
      vi.mocked(authenticate).mockResolvedValue({
        ...actor,
        method: "cookie",
      } as AuthenticatedActor);
      const response = await handler(
        new Request("http://localhost/api/test", {
          method: "POST",
          headers: {
            Origin: "https://foreign.example",
            Cookie: "session=synthetic",
          },
        }),
        context,
      );
      expect(response.status).toBe(403);
    },
  );
  it.each([summary, ask])(
    "fails closed when live session is revoked",
    async (handler) => {
      vi.mocked(authenticate)
        .mockResolvedValueOnce(actor)
        .mockRejectedValueOnce(new ApiError("UNAUTHENTICATED"));
      vi.mocked(groundedService).mockResolvedValue(
        {} as Awaited<ReturnType<typeof groundedService>>,
      );
      const response = await handler(
        new Request("http://localhost/api/test", {
          method: "POST",
          body: "{}",
          headers: { "content-type": "application/json" },
        }),
        context,
      );
      expect(response.status).toBe(401);
      expect(authenticate).toHaveBeenLastCalledWith(expect.any(Request), {
        liveSession: true,
      });
    },
  );
});

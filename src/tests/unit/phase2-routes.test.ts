import { beforeEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "@/lib/auth/server";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { workspaceService } from "@/modules/workspaces/runtime";
import { invitationService } from "@/modules/invitations/runtime";
import {
  GET,
  PATCH,
  DELETE,
} from "../../../app/api/workspaces/[workspaceId]/route";
import { GET as members } from "../../../app/api/workspaces/[workspaceId]/members/route";
import {
  PATCH as role,
  DELETE as remove,
} from "../../../app/api/workspaces/[workspaceId]/members/[userId]/route";
import {
  GET as invitations,
  POST as issue,
} from "../../../app/api/workspaces/[workspaceId]/invitations/route";
import { DELETE as revoke } from "../../../app/api/workspaces/[workspaceId]/invitations/[invitationId]/route";
import { POST as accept } from "../../../app/api/invitations/accept/route";

vi.mock("@/lib/auth/server", () => ({ authenticate: vi.fn() }));
vi.mock("@/modules/workspaces/runtime", () => ({ workspaceService: vi.fn() }));
vi.mock("@/modules/invitations/runtime", () => ({
  invitationService: vi.fn(),
}));
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const context = {
  params: Promise.resolve({
    workspaceId: "22222222-2222-4222-8222-222222222222",
    userId: actor.userId,
    invitationId: "33333333-3333-4333-8333-333333333333",
  }),
};
const routes = [
  ["GET", GET],
  ["PATCH", PATCH],
  ["DELETE", DELETE],
  ["GET", members],
  ["PATCH", role],
  ["DELETE", remove],
  ["GET", invitations],
  ["POST", issue],
  ["DELETE", revoke],
  ["POST", accept],
] as const;
beforeEach(() => {
  vi.mocked(authenticate).mockResolvedValue(actor);
});
describe("Phase 2 HTTP guards (mocked Auth/service boundaries)", () => {
  it.each(routes)(
    "authenticates before accessing a database for %s route %#",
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
      expect(workspaceService).not.toHaveBeenCalled();
      expect(invitationService).not.toHaveBeenCalled();
    },
  );
  it.each(routes.filter(([method]) => method !== "GET"))(
    "blocks cross-origin cookies on %s route %#",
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
      expect(workspaceService).not.toHaveBeenCalled();
      expect(invitationService).not.toHaveBeenCalled();
    },
  );
  it("serializes safe failures without leaking a token or database exception", async () => {
    vi.mocked(invitationService).mockRejectedValue(
      new Error("sensitive private token"),
    );
    const response = await accept(
      new Request("http://localhost/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"token":"invalid"}',
      }),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("sensitive");
  });
});

import { describe, expect, it, vi } from "vitest";
import {
  authorizeWorkspace,
  hasPermission,
  requireSameOrigin,
  workspaceRoleSchema,
  type Permission,
  type WorkspaceRole,
} from "@/lib/security/workspace";
import type { AuthenticatedActor } from "@/lib/auth/actor";

const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const workspaceId = "22222222-2222-4222-8222-222222222222";
const matrix: Record<WorkspaceRole, Permission[]> = {
  owner: ["read", "write", "manage_members", "approve_ai", "delete_workspace"],
  admin: ["read", "write", "manage_members", "approve_ai"],
  member: ["read", "write"],
  viewer: ["read"],
};
describe("workspace-scoped authorization", () => {
  it.each(Object.keys(matrix) as WorkspaceRole[])(
    "enforces the PRD permission matrix for %s",
    (role) => {
      for (const permission of matrix.owner)
        expect(hasPermission(role, permission)).toBe(
          matrix[role].includes(permission),
        );
    },
  );
  it("uses both verified actor and target workspace in membership lookup", async () => {
    const lookup = vi.fn().mockResolvedValue({ role: "member" });
    expect(
      await authorizeWorkspace(actor, workspaceId, "write", lookup),
    ).toMatchObject({ workspaceId, actorId: actor.userId, role: "member" });
    expect(lookup).toHaveBeenCalledWith(actor.userId, workspaceId);
  });
  it("does not authorize another workspace from a cached/global role", async () => {
    const lookup = vi
      .fn()
      .mockImplementation(async (_actorId, id) =>
        id === workspaceId ? { role: "owner" } : null,
      );
    await authorizeWorkspace(actor, workspaceId, "read", lookup);
    await expect(
      authorizeWorkspace(
        actor,
        "33333333-3333-4333-8333-333333333333",
        "read",
        lookup,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("distinguishes insufficient role from absent membership", async () => {
    await expect(
      authorizeWorkspace(actor, workspaceId, "write", async () => ({
        role: "viewer",
      })),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("rejects unknown roles and invalid workspace IDs", async () => {
    expect(workspaceRoleSchema.safeParse("superadmin").success).toBe(false);
    const lookup = vi.fn();
    await expect(
      authorizeWorkspace(actor, "invalid", "read", lookup),
    ).rejects.toMatchObject({ code: "INVALID_REQUEST" });
    expect(lookup).not.toHaveBeenCalled();
  });
  it("requires an explicit matching origin for cookie-authenticated writes", () => {
    const cookieActor = { ...actor, method: "cookie" } as AuthenticatedActor;
    expect(() =>
      requireSameOrigin(
        new Request("http://localhost/api/workspaces"),
        cookieActor,
      ),
    ).toThrow();
    expect(() =>
      requireSameOrigin(
        new Request("http://localhost/api/workspaces", {
          headers: { Origin: "https://other.example" },
        }),
        cookieActor,
      ),
    ).toThrow();
    expect(() =>
      requireSameOrigin(
        new Request("http://localhost/api/workspaces", {
          headers: { Origin: "http://localhost" },
        }),
        cookieActor,
      ),
    ).not.toThrow();
    expect(() =>
      requireSameOrigin(new Request("http://localhost/api/workspaces"), actor),
    ).not.toThrow();
  });
  it("uses the exact loopback Host after NextRequest normalization without merging origins", () => {
    const cookieActor = { ...actor, method: "cookie" } as AuthenticatedActor;
    const request = (host: string, origin: string) =>
      new Request("http://localhost:3000/api/workspaces", {
        headers: {
          Host: host,
          Origin: origin,
          "X-Forwarded-Host": "unrelated.example",
        },
      });
    expect(() =>
      requireSameOrigin(
        request("127.0.0.1:3000", "http://127.0.0.1:3000"),
        cookieActor,
      ),
    ).not.toThrow();
    expect(() =>
      requireSameOrigin(
        request("127.0.0.1:3000", "http://localhost:3000"),
        cookieActor,
      ),
    ).toThrow();
    expect(() =>
      requireSameOrigin(
        request("unrelated.example", "http://unrelated.example"),
        cookieActor,
      ),
    ).toThrow();
    expect(() =>
      requireSameOrigin(
        request("127.0.0.1:3000", "https://127.0.0.1:3000"),
        cookieActor,
      ),
    ).toThrow();
  });
});

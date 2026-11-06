import { describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError, describeError } from "@/lib/api/errors";
import {
  createInvitationSchema,
  acceptInvitationSchema,
} from "@/modules/invitations/schemas";
import {
  generateInvitationToken,
  hashInvitationToken,
} from "@/modules/invitations/token";
import { InvitationService } from "@/modules/invitations/service";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { WorkspaceService } from "@/modules/workspaces/service";
import { memberRoleSchema } from "@/modules/workspaces/schemas";
import {
  authorizeWorkspace,
  type WorkspaceRole,
} from "@/lib/security/workspace";

const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const id = "22222222-2222-4222-8222-222222222222";

describe("invitation security and administration validation (offline)", () => {
  it("generates 256-bit opaque tokens and deterministic SHA-256 lookup hashes", () => {
    const samples = Array.from({ length: 100 }, () =>
      generateInvitationToken(),
    );
    expect(new Set(samples.map((r) => r.token)).size).toBe(100);
    for (const { token, tokenHash } of samples) {
      expect(Buffer.from(token, "base64url")).toHaveLength(32);
      expect(acceptInvitationSchema.safeParse({ token }).success).toBe(true);
      expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(tokenHash).toBe(hashInvitationToken(token));
      expect(tokenHash).not.toContain(token);
    }
  });
  it.each([0, -1, 169, 1.5, "48", null, Infinity])(
    "rejects invalid expiration %s",
    (expiresInHours) => {
      expect(
        createInvitationSchema.safeParse({ role: "member", expiresInHours })
          .success,
      ).toBe(false);
    },
  );
  it.each(["owner", "superadmin", "", null])(
    "rejects invitation role %s",
    (role) => {
      expect(createInvitationSchema.safeParse({ role }).success).toBe(false);
      expect(memberRoleSchema.safeParse({ role }).success).toBe(false);
    },
  );
  it("defaults to 48 hours/single use and bounds all input", () => {
    expect(createInvitationSchema.parse({ role: "viewer" })).toEqual({
      role: "viewer",
      expiresInHours: 48,
      maxUses: 1,
    });
    for (const maxUses of [0, -1, 11, 1.5])
      expect(
        createInvitationSchema.safeParse({ role: "admin", maxUses }).success,
      ).toBe(false);
    for (const token of [
      "",
      "a".repeat(42),
      "a".repeat(44),
      "/".repeat(43),
      "a ".repeat(22),
    ])
      expect(acceptInvitationSchema.safeParse({ token }).success).toBe(false);
    expect(
      acceptInvitationSchema.safeParse({
        token: generateInvitationToken().token,
        userId: actor.userId,
      }).success,
    ).toBe(false);
    expect(
      createInvitationSchema.safeParse({ role: "member", workspaceId: id })
        .success,
    ).toBe(false);
  });
  it.each(["owner", "admin", "member", "viewer"] as WorkspaceRole[])(
    "applies administration permissions for %s",
    async (role) => {
      const operation = authorizeWorkspace(
        actor,
        id,
        "manage_members",
        async () => ({ role }),
      );
      if (role === "owner" || role === "admin")
        await expect(operation).resolves.toMatchObject({ role });
      else await expect(operation).rejects.toMatchObject({ code: "FORBIDDEN" });
    },
  );
  it("rejects owner role changes, extra identity fields and malformed IDs before SQL", () => {
    const withWorkspace = vi.fn();
    const service = new WorkspaceService({
      withWorkspace,
    } as unknown as WorkspaceRepository);
    for (const input of [{ role: "owner" }, { role: "viewer", userId: id }])
      expect(() =>
        service.changeRole(actor, id, actor.userId, input),
      ).toThrow();
    expect(() =>
      service.removeMember(actor, "invalid", actor.userId),
    ).toThrow();
    expect(withWorkspace).not.toHaveBeenCalled();
  });
  it("blocks owner modification even when a repository caller has administrative scope", async () => {
    const scope = await authorizeWorkspace(
      actor,
      id,
      "manage_members",
      async () => ({ role: "admin" }),
    );
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      for: vi.fn().mockResolvedValue([{ role: "owner" }]),
    };
    const repository = new WorkspaceRepository({
      select: () => chain,
    } as unknown as WorkspaceRepository["db"]);
    await expect(
      repository.targetMember(scope, actor.userId),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("preserves safe generic invitation errors without lookup details", () => {
    expect(describeError(new ApiError("INVITATION_UNAVAILABLE"))).toEqual({
      code: "INVITATION_UNAVAILABLE",
      status: 422,
      message: "The invitation cannot be used.",
    });
    expect(describeError(new Error("secret token / SQL"))).toMatchObject({
      code: "INTERNAL_ERROR",
      status: 500,
    });
  });
  it("requires the current transactional membership check for invitation administration", async () => {
    const withWorkspace = vi.fn().mockRejectedValue(new ApiError("FORBIDDEN"));
    const service = new InvitationService({
      withWorkspace,
    } as unknown as WorkspaceRepository);
    await expect(
      service.create(actor, id, { role: "member" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(withWorkspace.mock.calls[0]!.slice(0, 3)).toEqual([
      actor,
      id,
      "manage_members",
    ]);
  });
});

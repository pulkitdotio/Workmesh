import { describe, expect, it, vi } from "vitest";
import { WorkspaceService } from "@/modules/workspaces/service";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient } from "pg";
import { authorizeWorkspace } from "@/lib/security/workspace";

const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const target = "22222222-2222-4222-8222-222222222222";
describe("workspace service and repository boundaries", () => {
  it("validates input and never accepts a client-supplied role or identity", async () => {
    const create = vi.fn().mockResolvedValue({ id: target, role: "owner" });
    const service = new WorkspaceService({
      create,
    } as unknown as WorkspaceRepository);
    expect(await service.create(actor, { name: " Team " })).toEqual({
      id: target,
      role: "owner",
    });
    expect(create).toHaveBeenCalledExactlyOnceWith(actor, "Team");
    for (const input of [
      { name: "Team", role: "owner" },
      { name: "Team", userId: "forged" },
      { name: " " },
      { name: "a".repeat(121) },
    ]) {
      expect(() => service.create(actor, input)).toThrow();
    }
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("bounds pagination and forbids client identity filters", () => {
    const service = new WorkspaceService({} as WorkspaceRepository);
    for (const input of [
      { limit: 51 },
      { cursor: "invalid" },
      { userId: "forged" },
    ])
      expect(() => service.list(actor, input)).toThrow();
  });
  it("returns NOT_FOUND before reading an inaccessible workspace", async () => {
    const membership = vi.fn().mockResolvedValue(null);
    const scoped = vi.fn();
    const service = new WorkspaceService({
      membership,
      scoped,
    } as unknown as WorkspaceRepository);
    await expect(service.get(actor, target)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(membership).toHaveBeenCalledWith(actor.userId, target);
    expect(scoped).not.toHaveBeenCalled();
  });
  it("binds tenant and actor restrictions into actual Drizzle query parameters", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const repository = new WorkspaceRepository(
      drizzle({ query } as unknown as PoolClient),
    );
    await repository.list(actor, { limit: 20, cursor: target });
    expect(query.mock.calls[0]![1]).toEqual([actor.userId, target, 21]);
    expect(query.mock.calls[0]![0].text).toContain(
      '"workspace_memberships"."user_id" = $1',
    );
    const scope = await authorizeWorkspace(actor, target, "read", async () => ({
      role: "member",
    }));
    await repository.scoped(scope);
    expect(query.mock.calls[1]![1]).toEqual([target, actor.userId, 1]);
  });
});

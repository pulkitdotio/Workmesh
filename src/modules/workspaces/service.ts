import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import { authorizeWorkspace } from "@/lib/security/workspace";
import { createWorkspaceSchema, workspaceListSchema } from "./schemas";
import type { WorkspaceRepository } from "./repository";

export class WorkspaceService {
  constructor(private readonly repository: WorkspaceRepository) {}
  list(actor: AuthenticatedActor, input: unknown = {}) {
    const page = validateInput(workspaceListSchema, input);
    return databaseOperation(() => this.repository.list(actor, page));
  }
  create(actor: AuthenticatedActor, input: unknown) {
    const { name } = validateInput(createWorkspaceSchema, input);
    return databaseOperation(() => this.repository.create(actor, name));
  }
  me(actor: AuthenticatedActor) {
    return databaseOperation(async () => {
      const profile = await this.repository.profile(actor);
      const page = await this.repository.list(actor, { limit: 50 });
      return {
        id: profile.userId,
        profile: { displayName: profile.displayName },
        workspaces: page.data.map(({ id, role }) => ({ id, role })),
        pagination: page.pagination,
      };
    });
  }
  get(actor: AuthenticatedActor, workspaceId: string) {
    const id = validateInput(z.uuid(), workspaceId);
    return databaseOperation(async () => {
      const scope = await authorizeWorkspace(
        actor,
        id,
        "read",
        (actorId, targetId) => this.repository.membership(actorId, targetId),
      );
      const workspace = await this.repository.scoped(scope);
      if (!workspace) throw new ApiError("NOT_FOUND");
      return workspace;
    });
  }
}

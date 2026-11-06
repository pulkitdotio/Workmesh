import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { validateInput } from "@/lib/api/validation";
import { timePageSchema } from "@/lib/api/cursor";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { AuditRepository } from "./repository";

export class AuditService {
  constructor(private readonly workspace: WorkspaceRepository) {}
  list(actor: AuthenticatedActor, workspaceId: string, input: unknown = {}) {
    const id = validateInput(z.uuid(), workspaceId),
      page = validateInput(timePageSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(
        actor,
        id,
        "manage_members",
        (repository, scope) =>
          new AuditRepository(repository.db).list(scope, page),
      ),
    );
  }
}

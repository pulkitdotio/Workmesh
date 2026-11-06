import "server-only";
import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { workspaceListSchema } from "@/modules/workspaces/schemas";
import { InvitationRepository } from "./repository";
import { acceptInvitationSchema, createInvitationSchema } from "./schemas";
import { generateInvitationToken, hashInvitationToken } from "./token";

export class InvitationService {
  constructor(private readonly repository: WorkspaceRepository) {}
  create(actor: AuthenticatedActor, workspaceId: string, input: unknown) {
    const id = validateInput(z.uuid(), workspaceId);
    const values = validateInput(createInvitationSchema, input);
    return databaseOperation(() =>
      this.repository.withWorkspace(
        actor,
        id,
        "manage_members",
        async (repository, scope) => {
          const { token, tokenHash } = generateInvitationToken();
          const invitation = await new InvitationRepository(
            repository.db,
          ).create(scope, values, tokenHash);
          return { ...invitation, token };
        },
      ),
    );
  }
  list(actor: AuthenticatedActor, workspaceId: string, input: unknown = {}) {
    const id = validateInput(z.uuid(), workspaceId);
    const page = validateInput(workspaceListSchema, input);
    return databaseOperation(() =>
      this.repository.withWorkspace(
        actor,
        id,
        "manage_members",
        (repository, scope) =>
          new InvitationRepository(repository.db).list(scope, page),
      ),
    );
  }
  revoke(actor: AuthenticatedActor, workspaceId: string, invitationId: string) {
    const id = validateInput(z.uuid(), workspaceId);
    const target = validateInput(z.uuid(), invitationId);
    return databaseOperation(() =>
      this.repository.withWorkspace(
        actor,
        id,
        "manage_members",
        (repository, scope) =>
          new InvitationRepository(repository.db).revoke(scope, target),
      ),
    );
  }
  deactivate(actor: AuthenticatedActor, workspaceId: string) {
    const id = validateInput(z.uuid(), workspaceId);
    return databaseOperation(() =>
      this.repository.withWorkspace(
        actor,
        id,
        "delete_workspace",
        (repository, scope) =>
          new InvitationRepository(repository.db).deactivate(scope),
      ),
    );
  }
  accept(actor: AuthenticatedActor, input: unknown) {
    const { token } = validateInput(acceptInvitationSchema, input);
    return databaseOperation(() =>
      new InvitationRepository(this.repository.db).accept(
        actor,
        hashInvitationToken(token),
      ),
    );
  }
}

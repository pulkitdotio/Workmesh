import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { InvitationService } from "./service";

export function invitationService() {
  return databaseOperation(
    async () => new InvitationService(new WorkspaceRepository(getDatabase())),
  );
}

import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProposalService } from "./service";
export function proposalService() {
  return databaseOperation(
    async () => new ProposalService(new WorkspaceRepository(getDatabase())),
  );
}

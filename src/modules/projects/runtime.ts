import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectService } from "./service";
export function projectService() {
  return databaseOperation(
    async () => new ProjectService(new WorkspaceRepository(getDatabase())),
  );
}

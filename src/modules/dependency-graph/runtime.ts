import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { DependencyService } from "./service";
export function dependencyService() {
  return databaseOperation(
    async () => new DependencyService(new WorkspaceRepository(getDatabase())),
  );
}

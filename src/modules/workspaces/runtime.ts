import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "./repository";
import { WorkspaceService } from "./service";

export function workspaceService() {
  return databaseOperation(
    async () => new WorkspaceService(new WorkspaceRepository(getDatabase())),
  );
}

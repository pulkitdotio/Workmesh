import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { TaskService } from "./service";
export function taskService() {
  return databaseOperation(
    async () => new TaskService(new WorkspaceRepository(getDatabase())),
  );
}

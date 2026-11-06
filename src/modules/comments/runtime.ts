import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { CommentService } from "./service";
export function commentService() {
  return databaseOperation(
    async () => new CommentService(new WorkspaceRepository(getDatabase())),
  );
}

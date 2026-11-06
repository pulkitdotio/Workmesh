import "server-only";
import { getDatabase } from "@/lib/db/client";
import { databaseOperation } from "@/lib/db/errors";
import { WorkspaceRepository } from "@/modules/workspaces/repository";
import { AuditService } from "./service";
export function auditService() {
  return databaseOperation(
    async () => new AuditService(new WorkspaceRepository(getDatabase())),
  );
}

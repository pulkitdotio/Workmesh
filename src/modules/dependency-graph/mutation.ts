import "server-only";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import type { WorkspaceScope } from "@/lib/security/workspace";
import {
  validateDependency,
  type GraphSnapshot,
  type GraphEdge,
} from "./engine";
import { DependencyRepository } from "./repository";

// Shared by the authenticated edge API and approval's protected new-project snapshot.
export async function addValidatedDependency(
  repository: WorkspaceRepository,
  scope: WorkspaceScope,
  projectId: string,
  candidate: GraphEdge,
  snapshot: GraphSnapshot,
  context: { proposalId?: string } = {},
) {
  validateDependency(snapshot, candidate);
  const edge = await new DependencyRepository(repository.db).create(
    scope,
    projectId,
    candidate,
  );
  await repository.audit(
    scope,
    "task.dependency_added",
    "task_dependency",
    edge.id,
    { projectId, ...candidate, ...context },
  );
  return edge;
}

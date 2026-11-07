import "server-only";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { validateInput } from "@/lib/api/validation";
import { databaseOperation } from "@/lib/db/errors";
import { changedFields } from "@/lib/db/changes";
import type { WorkspaceRepository } from "@/modules/workspaces/repository";
import { ProjectRepository } from "@/modules/projects/repository";
import { DocumentRepository } from "./repository";
import { chunkDocument } from "./chunking";
import {
  documentIdSchema,
  createDocumentSchema,
  updateDocumentSchema,
  documentListSchema,
} from "./schemas";
export class DocumentService {
  constructor(private readonly workspace: WorkspaceRepository) {}
  list(actor: AuthenticatedActor, workspaceId: string, input: unknown = {}) {
    const id = validateInput(documentIdSchema, workspaceId),
      page = validateInput(documentListSchema, input);
    return databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "read", async (repo, scope) => {
        if (page.projectId)
          await new ProjectRepository(repo.db).get(scope, page.projectId);
        return new DocumentRepository(repo.db).list(scope, page);
      }),
    );
  }
  create(actor: AuthenticatedActor, workspaceId: string, input: unknown) {
    const id = validateInput(documentIdSchema, workspaceId),
      values = validateInput(createDocumentSchema, input);
    chunkDocument(values.body);
    return databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "write", async (repo, scope) => {
        if (values.projectId)
          await new ProjectRepository(repo.db).get(scope, values.projectId);
        const row = await new DocumentRepository(repo.db).create(scope, values);
        await repo.audit(scope, "document.created", "document", row.id, {
          contentHash: row.contentHash,
          contentVersion: row.contentVersion,
          projectId: row.projectId,
        });
        return row;
      }),
    );
  }
  get(actor: AuthenticatedActor, workspaceId: string, documentId: string) {
    const id = validateInput(documentIdSchema, workspaceId),
      doc = validateInput(documentIdSchema, documentId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "read", (repo, scope) =>
        new DocumentRepository(repo.db).get(scope, doc),
      ),
    );
  }
  update(
    actor: AuthenticatedActor,
    workspaceId: string,
    documentId: string,
    input: unknown,
  ) {
    const id = validateInput(documentIdSchema, workspaceId),
      doc = validateInput(documentIdSchema, documentId),
      values = validateInput(updateDocumentSchema, input);
    if (values.body !== undefined) chunkDocument(values.body);
    return databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "write", async (repo, scope) => {
        const docs = new DocumentRepository(repo.db),
          before = await docs.get(scope, doc),
          fields = changedFields(before, values);
        if (!fields.length) return before;
        if (values.projectId)
          await new ProjectRepository(repo.db).get(scope, values.projectId);
        const row = await docs.update(scope, before, values);
        await repo.audit(scope, "document.updated", "document", doc, {
          fields,
          contentVersion: row.contentVersion,
          contentHash: row.contentHash,
        });
        return row;
      }),
    );
  }
  remove(actor: AuthenticatedActor, workspaceId: string, documentId: string) {
    const id = validateInput(documentIdSchema, workspaceId),
      doc = validateInput(documentIdSchema, documentId);
    return databaseOperation(() =>
      this.workspace.withWorkspace(actor, id, "write", async (repo, scope) => {
        const docs = new DocumentRepository(repo.db),
          before = await docs.get(scope, doc);
        await docs.remove(scope, doc);
        await repo.audit(scope, "document.deleted", "document", doc, {
          contentVersion: before.contentVersion,
          contentHash: before.contentHash,
        });
        return { id: doc, deleted: true };
      }),
    );
  }
}

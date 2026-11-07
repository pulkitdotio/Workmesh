import "server-only";
export async function documentService() {
  const [{ getDatabase }, { WorkspaceRepository }, { DocumentService }] =
    await Promise.all([
      import("@/lib/db/client"),
      import("@/modules/workspaces/repository"),
      import("./service"),
    ]);
  return new DocumentService(new WorkspaceRepository(getDatabase()));
}
export async function indexingService() {
  const [{ getDatabase }, { WorkspaceRepository }, { IndexingService }] =
    await Promise.all([
      import("@/lib/db/client"),
      import("@/modules/workspaces/repository"),
      import("./indexing"),
    ]);
  return new IndexingService(new WorkspaceRepository(getDatabase()));
}
export async function searchService() {
  const [{ getDatabase }, { WorkspaceRepository }, { SearchService }] =
    await Promise.all([
      import("@/lib/db/client"),
      import("@/modules/workspaces/repository"),
      import("./search"),
    ]);
  return new SearchService(new WorkspaceRepository(getDatabase()));
}

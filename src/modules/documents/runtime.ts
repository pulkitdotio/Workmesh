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

import "server-only";
export async function groundedService() {
  const [{ getDatabase }, { WorkspaceRepository }, { GroundedService }] =
    await Promise.all([
      import("@/lib/db/client"),
      import("@/modules/workspaces/repository"),
      import("./service"),
    ]);
  return new GroundedService(new WorkspaceRepository(getDatabase()));
}

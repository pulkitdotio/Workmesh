import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { documentService } from "@/modules/documents/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; documentId: string };
export const GET = authenticatedRoute(
  async (_request, actor, { workspaceId, documentId }: Params) =>
    (await documentService()).get(actor, workspaceId, documentId),
);
export const PATCH = authenticatedRoute(
  async (request, actor, { workspaceId, documentId }: Params) =>
    (await documentService()).update(
      actor,
      workspaceId,
      documentId,
      await readJson(request, 131072),
    ),
);
export const DELETE = authenticatedRoute(
  async (_request, actor, { workspaceId, documentId }: Params) =>
    (await documentService()).remove(actor, workspaceId, documentId),
);

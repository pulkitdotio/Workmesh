import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { queryInput } from "@/lib/api/cursor";
import { paginatedResponse } from "@/lib/api/responses";
import { documentService } from "@/modules/documents/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await documentService()).list(actor, workspaceId, queryInput(request)),
  { serialize: paginatedResponse },
);
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await documentService()).create(
      actor,
      workspaceId,
      await readJson(request, 131072),
    ),
  { status: 201 },
);

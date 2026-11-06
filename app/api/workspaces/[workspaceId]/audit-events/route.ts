import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { queryInput } from "@/lib/api/cursor";
import { paginatedResponse } from "@/lib/api/responses";
import { auditService } from "@/modules/audit/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId }: { workspaceId: string }) =>
    (await auditService()).list(actor, workspaceId, queryInput(request)),
  { serialize: paginatedResponse },
);

import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { paginatedResponse } from "@/lib/api/responses";
import { workspaceService } from "@/modules/workspaces/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId }: { workspaceId: string }) =>
    (await workspaceService()).members(
      actor,
      workspaceId,
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  { serialize: paginatedResponse },
);

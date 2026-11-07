import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { searchService } from "@/modules/documents/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string };
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await searchService()).search(
      actor,
      workspaceId,
      await readJson(request, 8192),
    ),
);

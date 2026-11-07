import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { authenticate } from "@/lib/auth/server";
import { readJson } from "@/lib/api/body";
import { searchService } from "@/modules/documents/runtime";
import { assertMockOnly } from "@/lib/ai-mock-only";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string };
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) => {
    assertMockOnly(request, "embedding");
    return (await searchService()).search(
      actor,
      workspaceId,
      await readJson(request, 8192),
      () => authenticate(request, { liveSession: true }),
    );
  },
  { liveSession: true },
);

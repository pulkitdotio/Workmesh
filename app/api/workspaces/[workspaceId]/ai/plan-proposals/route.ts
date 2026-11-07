import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { authenticate } from "@/lib/auth/server";
import { readJson } from "@/lib/api/body";
import { queryInput } from "@/lib/api/cursor";
import { paginatedResponse } from "@/lib/api/responses";
import { proposalService } from "@/modules/ai/runtime";
import { assertMockOnly } from "@/lib/ai-mock-only";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await proposalService()).list(actor, workspaceId, queryInput(request)),
  { serialize: paginatedResponse },
);
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) => {
    assertMockOnly(request, "generation");
    return (await proposalService()).generate(
      actor,
      workspaceId,
      await readJson(request, 32768),
      () => authenticate(request, { liveSession: true }),
    );
  },
  { status: 201, liveSession: true },
);

import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { authenticate } from "@/lib/auth/server";
import { groundedService } from "@/modules/grounded/runtime";
import { assertMockOnly } from "@/lib/ai-mock-only";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = authenticatedRoute(
  async (
    request,
    _actor,
    { workspaceId, projectId }: { workspaceId: string; projectId: string },
  ) => {
    assertMockOnly(request, "generation");
    return (await groundedService()).summary(
      await authenticate(request, { liveSession: true }),
      workspaceId,
      projectId,
      await readJson(request, 2048),
      () => authenticate(request, { liveSession: true }),
    );
  },
);

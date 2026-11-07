import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { authenticate } from "@/lib/auth/server";
import { groundedService } from "@/modules/grounded/runtime";
import { assertMockOnly } from "@/lib/ai-mock-only";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId }: { workspaceId: string }) => {
    assertMockOnly(request, "both");
    return (await groundedService()).ask(
      actor,
      workspaceId,
      await readJson(request, 8192),
      () => authenticate(request, { liveSession: true }),
    );
  },
  { liveSession: true },
);

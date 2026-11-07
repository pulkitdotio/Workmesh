import { z } from "zod";
import { authenticate } from "@/lib/auth/server";
import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { validateInput } from "@/lib/api/validation";
import { indexingService } from "@/modules/documents/runtime";
import { assertMockOnly } from "@/lib/ai-mock-only";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; documentId: string };
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId, documentId }: Params) => {
    assertMockOnly(request, "embedding");
    validateInput(z.strictObject({}), await readJson(request));
    return (await indexingService()).reindex(
      actor,
      workspaceId,
      documentId,
      () => authenticate(request, { liveSession: true }),
    );
  },
  { liveSession: true },
);

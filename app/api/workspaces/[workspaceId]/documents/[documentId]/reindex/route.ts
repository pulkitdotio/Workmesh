import { z } from "zod";
import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { validateInput } from "@/lib/api/validation";
import { indexingService } from "@/modules/documents/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; documentId: string };
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId, documentId }: Params) => {
    validateInput(z.strictObject({}), await readJson(request));
    return (await indexingService()).reindex(actor, workspaceId, documentId);
  },
);

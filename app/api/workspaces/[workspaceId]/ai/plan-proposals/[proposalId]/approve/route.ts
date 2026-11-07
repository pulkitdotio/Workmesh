import { z } from "zod";
import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { validateInput } from "@/lib/api/validation";
import { proposalService } from "@/modules/ai/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; proposalId: string };
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId, proposalId }: Params) => {
    validateInput(z.strictObject({}), await readJson(request));
    return (await proposalService()).approve(actor, workspaceId, proposalId);
  },
  { liveSession: true },
);

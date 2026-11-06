import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { proposalService } from "@/modules/ai/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; proposalId: string };
export const GET = authenticatedRoute(
  async (_request, actor, { workspaceId, proposalId }: Params) =>
    (await proposalService()).get(actor, workspaceId, proposalId),
);

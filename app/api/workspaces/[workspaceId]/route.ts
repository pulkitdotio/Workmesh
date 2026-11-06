import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { workspaceService } from "@/modules/workspaces/runtime";
import { invitationService } from "@/modules/invitations/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string };
export const GET = authenticatedRoute(
  async (_request, actor, { workspaceId }: Params) =>
    (await workspaceService()).get(actor, workspaceId),
);
export const PATCH = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await workspaceService()).update(
      actor,
      workspaceId,
      await readJson(request),
    ),
);
export const DELETE = authenticatedRoute(
  async (_request, actor, { workspaceId }: Params) =>
    (await invitationService()).deactivate(actor, workspaceId),
);

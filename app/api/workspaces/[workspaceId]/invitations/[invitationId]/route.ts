import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { invitationService } from "@/modules/invitations/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const DELETE = authenticatedRoute(
  async (
    _request,
    actor,
    {
      workspaceId,
      invitationId,
    }: { workspaceId: string; invitationId: string },
  ) => (await invitationService()).revoke(actor, workspaceId, invitationId),
);

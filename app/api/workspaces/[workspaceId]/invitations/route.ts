import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { paginatedResponse } from "@/lib/api/responses";
import { invitationService } from "@/modules/invitations/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await invitationService()).list(
      actor,
      workspaceId,
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  { serialize: paginatedResponse },
);
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await invitationService()).create(
      actor,
      workspaceId,
      await readJson(request),
    ),
  { status: 201 },
);

import { authenticate } from "@/lib/auth/server";
import { requireSameOrigin } from "@/lib/security/workspace";
import { readJson } from "@/lib/api/body";
import { withApiHandler } from "@/lib/api/responses";
import { invitationService } from "@/modules/invitations/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = withApiHandler(
  async (request) => {
    const actor = await authenticate(request);
    requireSameOrigin(request, actor);
    return (await invitationService()).accept(actor, await readJson(request));
  },
  { private: true },
);

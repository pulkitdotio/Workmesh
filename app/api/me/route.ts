import { authenticate } from "@/lib/auth/server";
import { withApiHandler } from "@/lib/api/responses";
import { workspaceService } from "@/modules/workspaces/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = withApiHandler(
  async (request) => {
    const actor = await authenticate(request);
    return (await workspaceService()).me(actor);
  },
  { private: true },
);

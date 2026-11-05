import { authenticate } from "@/lib/auth/server";
import { paginatedResponse, withApiHandler } from "@/lib/api/responses";
import { readJson } from "@/lib/api/body";
import { requireSameOrigin } from "@/lib/security/workspace";
import { workspaceService } from "@/modules/workspaces/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = withApiHandler(
  async (request) => {
    const actor = await authenticate(request);
    return (await workspaceService()).list(
      actor,
      Object.fromEntries(new URL(request.url).searchParams),
    );
  },
  { private: true, serialize: paginatedResponse },
);

export const POST = withApiHandler(
  async (request) => {
    const actor = await authenticate(request);
    requireSameOrigin(request, actor);
    const input = await readJson(request);
    return (await workspaceService()).create(actor, input);
  },
  { status: 201, private: true },
);

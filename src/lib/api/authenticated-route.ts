import { authenticate } from "@/lib/auth/server";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { requireSameOrigin } from "@/lib/security/workspace";
import { withApiHandler } from "./responses";

export function authenticatedRoute<P extends Record<string, string>, T>(
  handler: (
    request: Request,
    actor: AuthenticatedActor,
    params: P,
  ) => Promise<T>,
  options: Parameters<typeof withApiHandler<T>>[1] = {},
) {
  return async (request: Request, context: { params: Promise<P> }) =>
    withApiHandler(
      async (incoming) => {
        const actor = await authenticate(incoming);
        if (!["GET", "HEAD"].includes(incoming.method))
          requireSameOrigin(incoming, actor);
        return handler(incoming, actor, await context.params);
      },
      { ...options, private: true },
    )(request);
}

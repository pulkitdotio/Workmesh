import "server-only";
import type { AuthenticatedActor } from "./actor";
import { ApiError } from "@/lib/api/errors";

export type ReverifyActor = () => Promise<AuthenticatedActor>;

// HTTP callers supply trusted live-session verification. Internal callers must
// already possess a verified actor; a callback can never replace its identity.
export async function reverifyActor(
  actor: AuthenticatedActor,
  verify?: ReverifyActor,
) {
  const fresh = verify ? await verify() : actor;
  if (fresh.userId !== actor.userId) throw new ApiError("UNAUTHENTICATED");
  return fresh;
}

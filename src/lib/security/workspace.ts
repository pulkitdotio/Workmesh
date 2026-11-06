import { z } from "zod";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { ApiError } from "@/lib/api/errors";
import { validateInput } from "@/lib/api/validation";

export const workspaceRoleSchema = z.enum([
  "owner",
  "admin",
  "member",
  "viewer",
]);
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;
export type Permission =
  "read" | "write" | "manage_members" | "approve_ai" | "delete_workspace";
const permissions: Record<WorkspaceRole, readonly Permission[]> = {
  owner: ["read", "write", "manage_members", "approve_ai", "delete_workspace"],
  admin: ["read", "write", "manage_members", "approve_ai"],
  member: ["read", "write"],
  viewer: ["read"],
};
export function hasPermission(role: WorkspaceRole, permission: Permission) {
  return permissions[role].includes(permission);
}

declare const authorized: unique symbol;
export type WorkspaceScope = Readonly<{
  workspaceId: string;
  actorId: string;
  role: WorkspaceRole;
  [authorized]: true;
}>;
export type MembershipLookup = (
  actorId: string,
  workspaceId: string,
) => Promise<{ role: WorkspaceRole } | null>;

export async function authorizeWorkspace(
  actor: AuthenticatedActor,
  workspaceId: string,
  permission: Permission,
  lookup: MembershipLookup,
): Promise<WorkspaceScope> {
  const id = validateInput(z.uuid(), workspaceId);
  const membership = await lookup(actor.userId, id);
  // Same response for absent and inaccessible workspace: no existence disclosure.
  if (!membership) throw new ApiError("NOT_FOUND");
  const role = workspaceRoleSchema.parse(membership.role);
  if (!hasPermission(role, permission)) throw new ApiError("FORBIDDEN");
  return Object.freeze({
    workspaceId: id,
    actorId: actor.userId,
    role,
  }) as WorkspaceScope;
}

export function requireSameOrigin(request: Request, actor: AuthenticatedActor) {
  if (actor.method === "bearer") return;
  const target = new URL(request.url);
  // NextRequest rewrites loopback URLs to localhost. Preserve the browser's
  // actual authority for CSRF checks instead of treating distinct origins alike.
  const host = request.headers.get("host");
  if (host) {
    let incoming: URL;
    try {
      incoming = new URL(`${target.protocol}//${host}`);
    } catch {
      throw new ApiError("FORBIDDEN");
    }
    if (
      incoming.host !== host.toLowerCase() ||
      incoming.username ||
      incoming.password
    )
      throw new ApiError("FORBIDDEN");
    const normalizedLoopback =
      target.hostname === "localhost" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(incoming.hostname) &&
      incoming.port === target.port;
    if (incoming.origin !== target.origin && !normalizedLoopback)
      throw new ApiError("FORBIDDEN");
    target.host = incoming.host;
  }
  if (
    request.headers.get("origin") !== target.origin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    throw new ApiError("FORBIDDEN");
}

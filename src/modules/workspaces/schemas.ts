import { z } from "zod";
export const createWorkspaceSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
});
export const workspaceListSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.uuid().optional(),
});
export type WorkspacePage = z.infer<typeof workspaceListSchema>;
export const memberRoleSchema = z.strictObject({
  role: z.enum(["admin", "member", "viewer"]),
});

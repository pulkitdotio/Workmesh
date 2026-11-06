import { z } from "zod";

export const invitationRoleSchema = z.enum(["admin", "member", "viewer"]);
export const createInvitationSchema = z.strictObject({
  role: invitationRoleSchema,
  expiresInHours: z.number().int().min(1).max(168).default(48),
  maxUses: z.number().int().min(1).max(10).default(1),
});
export const acceptInvitationSchema = z.strictObject({
  token: z
    .string()
    .length(43)
    .regex(/^[A-Za-z0-9_-]{43}$/),
});
export type CreateInvitation = z.infer<typeof createInvitationSchema>;

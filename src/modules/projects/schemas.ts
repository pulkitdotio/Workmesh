import { z } from "zod";
import { workspaceListSchema } from "@/modules/workspaces/schemas";

export const projectStatusSchema = z.enum([
  "planned",
  "active",
  "on_hold",
  "completed",
]);
const fields = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .refine((value) => !value.includes("\0")),
  description: z
    .string()
    .max(4000)
    .refine((value) => !value.includes("\0"))
    .nullable(),
  status: projectStatusSchema,
};
export const createProjectSchema = z.strictObject({
  ...fields,
  description: fields.description.default(null),
  status: fields.status.default("planned"),
});
export const updateProjectSchema = z
  .strictObject(fields)
  .partial()
  .refine((input) => Object.values(input).some((value) => value !== undefined));
export const projectListSchema = workspaceListSchema.extend({
  status: projectStatusSchema.optional(),
});
export type CreateProject = z.infer<typeof createProjectSchema>;
export type UpdateProject = z.infer<typeof updateProjectSchema>;
export type ProjectPage = z.infer<typeof projectListSchema>;

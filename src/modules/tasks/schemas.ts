import { z } from "zod";
import { workspaceListSchema } from "@/modules/workspaces/schemas";

export const taskStatusSchema = z.enum([
  "todo",
  "in_progress",
  "blocked",
  "done",
]);
export const taskPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);
const fields = {
  title: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((value) => !value.includes("\0")),
  description: z
    .string()
    .max(4000)
    .refine((value) => !value.includes("\0"))
    .nullable(),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  dueAt: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .nullable(),
  assigneeId: z.uuid().nullable(),
};
export const createTaskSchema = z.strictObject({
  ...fields,
  description: fields.description.default(null),
  status: fields.status.default("todo"),
  priority: fields.priority.default("medium"),
  dueAt: fields.dueAt.default(null),
  assigneeId: fields.assigneeId.default(null),
});
export const updateTaskSchema = z
  .strictObject(fields)
  .partial()
  .refine((input) => Object.values(input).some((value) => value !== undefined));
export const taskListSchema = workspaceListSchema.extend({
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  assigneeId: z.union([z.uuid(), z.literal("unassigned")]).optional(),
});
export type CreateTask = z.infer<typeof createTaskSchema>;
export type UpdateTask = z.infer<typeof updateTaskSchema>;
export type TaskPage = z.infer<typeof taskListSchema>;

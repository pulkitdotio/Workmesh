import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { createProjectSchema } from "@/modules/projects/schemas";
import { createTaskSchema, taskPrioritySchema } from "@/modules/tasks/schemas";
import {
  validateDependency,
  type GraphEdge,
} from "@/modules/dependency-graph/engine";

export const PLAN_SCHEMA_VERSION = "plan-v1";
export const PLAN_LIMITS = {
  brief: 5000,
  tasks: 30,
  edges: 60,
  responseBytes: 131072,
  planBytes: 98304,
} as const;
const tempId = z.string().regex(/^t[a-z0-9_-]{1,31}$/);
const plannedTask = z.strictObject({
  tempId,
  title: createTaskSchema.shape.title,
  description: createTaskSchema.shape.description.removeDefault(),
  priority: taskPrioritySchema,
  dueAt: z.iso.datetime({ offset: true }).max(40).nullable(),
});
export const planSchema = z
  .strictObject({
    project: z.strictObject({
      name: createProjectSchema.shape.name,
      description: createProjectSchema.shape.description.removeDefault(),
    }),
    tasks: z.array(plannedTask).min(1).max(PLAN_LIMITS.tasks),
    dependencies: z
      .array(
        z.strictObject({ prerequisiteTempId: tempId, dependentTempId: tempId }),
      )
      .max(PLAN_LIMITS.edges),
    milestones: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(80)
          .refine((value) => !value.includes("\0")),
      )
      .max(10)
      .optional(),
  })
  .superRefine((plan, ctx) => {
    const ids = new Set(plan.tasks.map((task) => task.tempId));
    if (ids.size !== plan.tasks.length)
      ctx.addIssue({
        code: "custom",
        message: "Temporary task IDs must be unique.",
      });
    const snapshot = {
      tasks: plan.tasks.map((task) => ({
        id: task.tempId,
        status: "todo" as const,
        dueAt: task.dueAt ? new Date(task.dueAt) : null,
      })),
      edges: [] as GraphEdge[],
    };
    for (const edge of plan.dependencies) {
      const candidate = {
        prerequisiteTaskId: edge.prerequisiteTempId,
        dependentTaskId: edge.dependentTempId,
      };
      try {
        validateDependency(snapshot, candidate);
        snapshot.edges.push(candidate);
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "Dependencies must form a unique, scoped DAG.",
        });
        break;
      }
    }
    if (Buffer.byteLength(JSON.stringify(plan), "utf8") > PLAN_LIMITS.planBytes)
      ctx.addIssue({ code: "custom", message: "The plan is too large." });
  });
export type Plan = z.infer<typeof planSchema>;
// Zod's JSON Schema describes the provider shape; cross-reference/DAG checks run again locally.
export const planJsonSchema = z.toJSONSchema(planSchema, { target: "draft-7" });
export function parsePlanResponse(raw: unknown): Plan {
  if (
    typeof raw !== "string" ||
    !raw.trim() ||
    Buffer.byteLength(raw, "utf8") > PLAN_LIMITS.responseBytes
  )
    throw new ApiError("AI_INVALID_RESPONSE");
  try {
    const value: unknown = JSON.parse(raw);
    return planSchema.parse(value);
  } catch {
    throw new ApiError("AI_INVALID_RESPONSE");
  }
}
export const proposalInputSchema = z.strictObject({
  brief: z
    .string()
    .trim()
    .min(1)
    .max(PLAN_LIMITS.brief)
    .refine((value) => !value.includes("\0")),
  targetProjectId: z
    .uuid()
    .transform((value) => value.toLowerCase())
    .nullable()
    .default(null),
});
export const proposalStatuses = [
  "pending",
  "approved",
  "rejected",
  "failed",
] as const;
export const proposalListSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.uuid().optional(),
  status: z.enum(proposalStatuses).optional(),
});
export type ProposalPage = z.infer<typeof proposalListSchema>;
export const resourceMapSchema = z
  .strictObject({
    projectId: z.uuid(),
    taskIds: z.record(tempId, z.uuid()),
    dependencyIds: z.array(z.uuid()).max(60),
  })
  .refine((value) => {
    const ids = Object.values(value.taskIds);
    return (
      ids.length >= 1 &&
      ids.length <= 30 &&
      new Set(ids).size === ids.length &&
      new Set(value.dependencyIds).size === value.dependencyIds.length
    );
  });
export type ResourceMap = z.infer<typeof resourceMapSchema>;

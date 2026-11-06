import { z } from "zod";
export const graphScopeSchema = z.strictObject({
  workspaceId: z.uuid(),
  projectId: z.uuid(),
});
export const createDependencySchema = z.strictObject({
  prerequisiteTaskId: z.uuid(),
  dependentTaskId: z.uuid(),
});
export const dependencyListSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.uuid().optional(),
});
export const riskQuerySchema = z.strictObject({});
export type DependencyPage = z.infer<typeof dependencyListSchema>;

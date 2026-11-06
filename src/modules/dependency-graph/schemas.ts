import { z } from "zod";
// PostgreSQL UUIDs are case-insensitive; match their canonical form before Map lookups.
const uuid = z.uuid().transform((value) => value.toLowerCase());
export const graphScopeSchema = z.strictObject({
  workspaceId: uuid,
  projectId: uuid,
});
export const createDependencySchema = z.strictObject({
  prerequisiteTaskId: uuid,
  dependentTaskId: uuid,
});
export const dependencyListSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: uuid.optional(),
});
export const riskQuerySchema = z.strictObject({});
export type DependencyPage = z.infer<typeof dependencyListSchema>;

// Generation grammar only. The authoritative planSchema validates every limit,
// unknown field, date, temporary ID and DAG before persistence and approval.
// Keep this deliberately smaller than Zod's full Draft-7 export.
export const geminiPlanOutputSchema = {
  type: "object",
  properties: {
    project: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: ["string", "null"] },
      },
      required: ["name", "description"],
    },
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          tempId: { type: "string" },
          title: { type: "string" },
          description: { type: ["string", "null"] },
          priority: {
            type: "string",
            enum: ["low", "medium", "high", "urgent"],
          },
          dueAt: { type: ["string", "null"] },
        },
        required: ["tempId", "title", "description", "priority", "dueAt"],
      },
    },
    dependencies: {
      type: "array",
      items: {
        type: "object",
        properties: {
          prerequisiteTempId: { type: "string" },
          dependentTempId: { type: "string" },
        },
        required: ["prerequisiteTempId", "dependentTempId"],
      },
    },
    milestones: { type: "array", items: { type: "string" } },
  },
  required: ["project", "tasks", "dependencies"],
} as const;

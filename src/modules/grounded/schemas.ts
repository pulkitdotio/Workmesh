import { z } from "zod";
import { validText } from "@/modules/documents/chunking";
export const GROUNDED_LIMITS = {
  facts: 32,
  citations: 5,
  selections: 6,
  contextBytes: 16384,
  responseBytes: 16384,
  outputTokens: 2048,
} as const;
export const selectionSchema = z
  .strictObject({
    selections: z
      .array(
        z.strictObject({
          id: z.string().min(1).max(80),
          text: z.string().min(1).max(900).refine(validText),
        }),
      )
      .max(GROUNDED_LIMITS.selections),
  })
  .refine(
    (v) => new Set(v.selections.map((s) => s.id)).size === v.selections.length,
  );
export type Selections = z.infer<typeof selectionSchema>;
export type Evidence = { id: string; text: string };
export type GroundedContext = {
  purpose: "health" | "ask";
  question: string;
  evidence: Evidence[];
};
export const askSchema = z.strictObject({
  query: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine((v) => Buffer.byteLength(v) <= 1800 && validText(v)),
  limit: z.number().int().min(1).max(5).default(5),
});
export const summarySchema = z.strictObject({});
export const idsSchema = z.strictObject({
  workspaceId: z.uuid().transform((v) => v.toLowerCase()),
  projectId: z.uuid().transform((v) => v.toLowerCase()),
});

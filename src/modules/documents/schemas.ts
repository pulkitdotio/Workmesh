import { z } from "zod";
import { DOCUMENT_LIMITS, validText } from "./chunking";
export const documentIdSchema = z
  .uuid()
  .transform((value) => value.toLowerCase());
const title = z.string().trim().min(1).max(180).refine(validText);
const body = z
  .string()
  .min(1)
  .max(DOCUMENT_LIMITS.body)
  .refine(
    (value) =>
      !!value.trim() &&
      Buffer.byteLength(value) <= DOCUMENT_LIMITS.bodyBytes &&
      validText(value),
  );
export const createDocumentSchema = z.strictObject({
  title,
  body,
  projectId: documentIdSchema.nullable().default(null),
});
export const updateDocumentSchema = z
  .strictObject({
    title: title.optional(),
    body: body.optional(),
    projectId: documentIdSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export const documentListSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: documentIdSchema.optional(),
  projectId: documentIdSchema.optional(),
});
export const searchSchema = z.strictObject({
  query: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine((value) => Buffer.byteLength(value) <= 1800 && validText(value)),
  limit: z.number().int().min(1).max(20).default(5),
});
export const searchResultSchema = z.strictObject({
  documentId: z.uuid(),
  chunkId: z.uuid(),
  title: z.string().max(180),
  excerpt: z.string().max(900),
  score: z.number().finite().min(-1).max(1),
  chunkIndex: z.number().int().nonnegative(),
  contentVersion: z.number().int().positive(),
  contentHash: z.string().length(64),
});
export type DocumentPage = z.infer<typeof documentListSchema>;
export type CreateDocument = z.infer<typeof createDocumentSchema>;
export type UpdateDocument = z.infer<typeof updateDocumentSchema>;

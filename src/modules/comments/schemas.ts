import { z } from "zod";
export const createCommentSchema = z.strictObject({
  body: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .refine((value) => !value.includes("\0")),
});

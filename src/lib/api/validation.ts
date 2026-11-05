import type { z } from "zod";
import { ApiError } from "@/lib/api/errors";

export function validateInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    // Zod issues may contain rejected input or custom messages; keep them private.
    throw new ApiError("INVALID_REQUEST");
  }
  return result.data;
}

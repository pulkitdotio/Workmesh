import { z } from "zod";
import { ApiError } from "./errors";

const cursorValue = z.strictObject({
  createdAt: z.iso.datetime({ precision: 6 }),
  id: z.uuid(),
});
export type TimeCursor = z.infer<typeof cursorValue>;
export const timeCursorSchema = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9_-]+$/)
  .transform((value, ctx) => {
    const decoded = Buffer.from(value, "base64url").toString("utf8").split("|");
    const parsed = cursorValue.safeParse({
      createdAt: decoded[0],
      id: decoded[1],
    });
    if (
      decoded.length !== 2 ||
      !parsed.success ||
      Buffer.from(decoded.join("|"), "utf8").toString("base64url") !== value
    ) {
      ctx.addIssue({ code: "custom", message: "Invalid cursor" });
      return z.NEVER;
    }
    return parsed.data;
  });
export function encodeTimeCursor(cursor: TimeCursor) {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`, "utf8").toString(
    "base64url",
  );
}
export const timePageSchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: timeCursorSchema.optional(),
});
export type TimePage = z.infer<typeof timePageSchema>;
export function timePage<T extends { id: string; cursorTime: string }>(
  rows: T[],
  page: TimePage,
) {
  const selected = rows.slice(0, page.limit);
  const last = selected.at(-1);
  return {
    data: selected.map(({ cursorTime, ...row }) => {
      void cursorTime;
      return row;
    }),
    pagination: {
      limit: page.limit,
      nextCursor:
        rows.length > page.limit && last
          ? encodeTimeCursor({ id: last.id, createdAt: last.cursorTime })
          : null,
    },
  };
}
export function queryInput(request: Request) {
  const params = new URL(request.url).searchParams;
  if (new Set(params.keys()).size !== [...params].length)
    throw new ApiError("INVALID_REQUEST");
  return Object.fromEntries(params);
}

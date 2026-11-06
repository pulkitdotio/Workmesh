import { and, eq, gt, lt, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { TimeCursor } from "@/lib/api/cursor";

// JS Date truncates PostgreSQL microseconds; encode the full SQL timestamp.
export const cursorTimestamp = (column: AnyPgColumn) =>
  sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
export function timeBoundary(
  time: AnyPgColumn,
  id: AnyPgColumn,
  cursor: TimeCursor | undefined,
  newestFirst = false,
) {
  if (!cursor) return undefined;
  const timestamp = sql`${cursor.createdAt}::timestamptz`;
  return or(
    newestFirst ? lt(time, timestamp) : gt(time, timestamp),
    and(eq(time, timestamp), gt(id, cursor.id)),
  );
}

import type { UpdateTask } from "./schemas";
import { changedFields } from "@/lib/db/changes";

export function completionChange(
  currentStatus: string,
  requestedStatus?: string,
): "set" | "clear" | "preserve" {
  if (requestedStatus === undefined || requestedStatus === currentStatus)
    return "preserve";
  if (requestedStatus === "done") return "set";
  return currentStatus === "done" ? "clear" : "preserve";
}
export function taskUpdateAudits(
  before: { status: string; assigneeId: string | null } & Record<
    string,
    unknown
  >,
  patch: UpdateTask,
) {
  const fields = changedFields(before, patch);
  if (!fields.length) return [];
  const events: { action: string; metadata: Record<string, unknown> }[] = [
    { action: "task.updated", metadata: { fields } },
  ];
  if (fields.includes("status"))
    events.push({
      action: "task.status_changed",
      metadata: { previousStatus: before.status, status: patch.status },
    });
  if (fields.includes("assigneeId"))
    events.push({
      action: "task.assigned",
      metadata: {
        previousAssigneeId: before.assigneeId,
        assigneeId: patch.assigneeId,
      },
    });
  return events;
}

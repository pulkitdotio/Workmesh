import "server-only";
import { sql } from "drizzle-orm";
import type { DatabaseSession } from "@/lib/db/client";
import type { WorkspaceScope } from "@/lib/security/workspace";

// Set-based cleanup keeps every affected task and its audit in the member-removal
// transaction, without loading an unbounded list of assignments into Node memory.
export async function unassignMemberTasks(
  db: DatabaseSession,
  scope: WorkspaceScope,
  userId: string,
) {
  const result = await db.execute(sql`
    with unassigned as (
      update public.tasks set assignee_id = null, updated_at = clock_timestamp()
      where workspace_id = ${scope.workspaceId}::uuid and assignee_id = ${userId}::uuid
      returning id, project_id
    ), recorded as (
      insert into public.audit_events(workspace_id, actor_user_id, actor_type, action, entity_type, entity_id, metadata)
      select ${scope.workspaceId}::uuid, ${scope.actorId}::uuid, 'user', 'task.assigned', 'task', id,
        jsonb_build_object('projectId', project_id, 'previousAssigneeId', ${userId}::uuid,
          'assigneeId', null, 'reason', 'membership_removed') from unassigned
      returning id
    ) select count(*)::int as count from recorded
  `);
  return Number(result.rows[0]!.count);
}

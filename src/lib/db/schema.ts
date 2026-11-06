import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

const timestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow(),
});

// auth.users is an existing Supabase table: referenced, never exported/managed here.
export const profiles = pgTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "restrict" }),
  displayName: varchar("display_name", { length: 120 }),
  ...timestamps(),
}).enableRLS();

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    ...timestamps(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
  },
  (t) => [
    check(
      "workspaces_name_nonempty",
      sql`length(btrim(${t.name})) between 1 and 120`,
    ),
    index("workspaces_created_by_idx").on(t.createdBy),
  ],
).enableRLS();

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    status: text("status", {
      enum: ["planned", "active", "on_hold", "completed"],
    })
      .notNull()
      .default("planned"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("projects_workspace_id_unique").on(t.workspaceId, t.id),
    index("projects_workspace_updated_idx").on(t.workspaceId, t.updatedAt),
    index("projects_workspace_status_id_idx").on(t.workspaceId, t.status, t.id),
    index("projects_created_by_idx").on(t.createdBy),
    check(
      "projects_name_valid",
      sql`length(btrim(${t.name})) between 1 and 160`,
    ),
    check(
      "projects_description_valid",
      sql`${t.description} is null or length(${t.description}) <= 4000`,
    ),
    check(
      "projects_status_valid",
      sql`${t.status} in ('planned', 'active', 'on_hold', 'completed')`,
    ),
  ],
).enableRLS();

export const workspaceInvitations = pgTable(
  "workspace_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    tokenHash: text("token_hash").notNull(),
    role: text("role", { enum: ["admin", "member", "viewer"] }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    maxUses: integer("max_uses").notNull().default(1),
    usesCount: integer("uses_count").notNull().default(0),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("invitations_token_hash_unique").on(t.tokenHash),
    index("invitations_workspace_id_idx").on(t.workspaceId, t.id),
    index("invitations_created_by_idx").on(t.createdBy),
    check(
      "invitations_role_valid",
      sql`${t.role} in ('admin', 'member', 'viewer')`,
    ),
    check("invitations_hash_valid", sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "invitations_uses_valid",
      sql`${t.maxUses} between 1 and 10 and ${t.usesCount} between 0 and ${t.maxUses}`,
    ),
    check(
      "invitations_expiry_valid",
      sql`${t.expiresAt} > ${t.createdAt} and ${t.expiresAt} <= ${t.createdAt} + interval '168 hours'`,
    ),
  ],
).enableRLS();

export const workspaceMemberships = pgTable(
  "workspace_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    role: text("role", {
      enum: ["owner", "admin", "member", "viewer"],
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("memberships_workspace_user_unique").on(
      t.workspaceId,
      t.userId,
    ),
    uniqueIndex("memberships_one_owner_unique")
      .on(t.workspaceId)
      .where(sql`${t.role} = 'owner'`),
    index("memberships_user_workspace_idx").on(t.userId, t.workspaceId),
    check(
      "memberships_role_valid",
      sql`${t.role} in ('owner', 'admin', 'member', 'viewer')`,
    ),
  ],
).enableRLS();

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => profiles.userId, {
      onDelete: "set null",
    }),
    actorType: text("actor_type", {
      enum: ["user", "system", "ai_proposal"],
    }).notNull(),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 100 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "audit_actor_type_valid",
      sql`${t.actorType} in ('user', 'system', 'ai_proposal')`,
    ),
    check("audit_metadata_object", sql`jsonb_typeof(${t.metadata}) = 'object'`),
    index("audit_workspace_created_idx").on(
      t.workspaceId,
      t.createdAt.desc(),
      t.id,
    ),
  ],
).enableRLS();

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id").notNull(),
    projectId: uuid("project_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    status: text("status", { enum: ["todo", "in_progress", "blocked", "done"] })
      .notNull()
      .default("todo"),
    priority: text("priority", { enum: ["low", "medium", "high", "urgent"] })
      .notNull()
      .default("medium"),
    dueAt: timestamp("due_at", { withTimezone: true, mode: "date" }),
    assigneeId: uuid("assignee_id"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    ...timestamps(),
    completedAt: timestamp("completed_at", {
      withTimezone: true,
      mode: "date",
    }),
  },
  (t) => [
    uniqueIndex("tasks_scope_id_unique").on(t.workspaceId, t.projectId, t.id),
    foreignKey({
      name: "tasks_project_scope_fk",
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "tasks_assignee_membership_fk",
      columns: [t.workspaceId, t.assigneeId],
      foreignColumns: [
        workspaceMemberships.workspaceId,
        workspaceMemberships.userId,
      ],
    }).onDelete("restrict"),
    index("tasks_scope_status_due_idx").on(
      t.workspaceId,
      t.projectId,
      t.status,
      t.dueAt,
    ),
    index("tasks_scope_priority_id_idx").on(
      t.workspaceId,
      t.projectId,
      t.priority,
      t.id,
    ),
    index("tasks_assignee_status_idx").on(t.assigneeId, t.status),
    index("tasks_created_by_idx").on(t.createdBy),
    check(
      "tasks_title_valid",
      sql`length(btrim(${t.title})) between 1 and 200`,
    ),
    check(
      "tasks_description_valid",
      sql`${t.description} is null or length(${t.description}) <= 4000`,
    ),
    check(
      "tasks_status_valid",
      sql`${t.status} in ('todo', 'in_progress', 'blocked', 'done')`,
    ),
    check(
      "tasks_priority_valid",
      sql`${t.priority} in ('low', 'medium', 'high', 'urgent')`,
    ),
    check(
      "tasks_completion_valid",
      sql`(${t.status} = 'done') = (${t.completedAt} is not null)`,
    ),
  ],
).enableRLS();

export const taskComments = pgTable(
  "task_comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id").notNull(),
    projectId: uuid("project_id").notNull(),
    taskId: uuid("task_id").notNull(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "comments_task_scope_fk",
      columns: [t.workspaceId, t.projectId, t.taskId],
      foreignColumns: [tasks.workspaceId, tasks.projectId, tasks.id],
    }).onDelete("cascade"),
    index("comments_scope_created_idx").on(
      t.workspaceId,
      t.projectId,
      t.taskId,
      t.createdAt,
      t.id,
    ),
    index("comments_author_idx").on(t.authorId),
    check(
      "comments_body_valid",
      sql`length(btrim(${t.body})) between 1 and 2000`,
    ),
  ],
).enableRLS();

export const taskDependencies = pgTable(
  "task_dependencies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id").notNull(),
    projectId: uuid("project_id").notNull(),
    prerequisiteTaskId: uuid("prerequisite_task_id").notNull(),
    dependentTaskId: uuid("dependent_task_id").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "dependencies_prerequisite_scope_fk",
      columns: [t.workspaceId, t.projectId, t.prerequisiteTaskId],
      foreignColumns: [tasks.workspaceId, tasks.projectId, tasks.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "dependencies_dependent_scope_fk",
      columns: [t.workspaceId, t.projectId, t.dependentTaskId],
      foreignColumns: [tasks.workspaceId, tasks.projectId, tasks.id],
    }).onDelete("cascade"),
    check(
      "dependencies_no_self",
      sql`${t.prerequisiteTaskId} <> ${t.dependentTaskId}`,
    ),
    uniqueIndex("dependencies_edge_unique").on(
      t.projectId,
      t.prerequisiteTaskId,
      t.dependentTaskId,
    ),
    index("dependencies_outgoing_idx").on(
      t.workspaceId,
      t.projectId,
      t.prerequisiteTaskId,
      t.dependentTaskId,
    ),
    index("dependencies_incoming_idx").on(
      t.workspaceId,
      t.projectId,
      t.dependentTaskId,
      t.prerequisiteTaskId,
    ),
    index("dependencies_scope_id_idx").on(t.workspaceId, t.projectId, t.id),
    index("dependencies_created_by_idx").on(t.createdBy),
  ],
).enableRLS();

export const planProposals = pgTable(
  "plan_proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    targetProjectId: uuid("target_project_id"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    brief: text("brief").notNull(),
    proposedPlan: jsonb("proposed_plan").$type<unknown>(),
    status: text("status", {
      enum: ["pending", "approved", "rejected", "failed"],
    })
      .notNull()
      .default("pending"),
    provider: text("provider", { enum: ["mock", "gemini"] }).notNull(),
    model: varchar("model", { length: 120 }).notNull(),
    schemaVersion: varchar("schema_version", { length: 40 }).notNull(),
    promptVersion: varchar("prompt_version", { length: 40 }).notNull(),
    errorCode: varchar("error_code", { length: 64 }),
    approvedBy: uuid("approved_by").references(() => profiles.userId, {
      onDelete: "restrict",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }),
    rejectedBy: uuid("rejected_by").references(() => profiles.userId, {
      onDelete: "restrict",
    }),
    rejectedAt: timestamp("rejected_at", { withTimezone: true, mode: "date" }),
    createdResourceMap: jsonb("created_resource_map").$type<unknown>(),
    ...timestamps(),
  },
  (t) => [
    foreignKey({
      name: "proposals_target_scope_fk",
      columns: [t.workspaceId, t.targetProjectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("restrict"),
    check("proposals_new_project_only", sql`${t.targetProjectId} is null`),
    check(
      "proposals_brief_valid",
      sql`length(btrim(${t.brief})) between 1 and 5000`,
    ),
    check(
      "proposals_status_valid",
      sql`${t.status} in ('pending','approved','rejected','failed')`,
    ),
    check(
      "proposals_provider_valid",
      sql`${t.provider} in ('mock','gemini') and ${t.model} ~ '^[a-z0-9][a-z0-9._-]{0,119}$'`,
    ),
    check(
      "proposals_versions_valid",
      sql`${t.schemaVersion} ~ '^[a-z0-9-]{1,40}$' and ${t.promptVersion} ~ '^[a-z0-9-]{1,40}$'`,
    ),
    check(
      "proposals_plan_valid",
      sql`(${t.status} = 'failed' and ${t.proposedPlan} is null and ${t.errorCode} is not null) or (${t.status} <> 'failed' and jsonb_typeof(${t.proposedPlan}) = 'object' and ${t.proposedPlan} is not null and ${t.errorCode} is null and octet_length(${t.proposedPlan}::text) <= 131072)`,
    ),
    check(
      "proposals_decision_valid",
      sql`(${t.status} = 'approved' and ${t.approvedBy} is not null and ${t.approvedAt} is not null and ${t.approvedAt} >= ${t.createdAt} and ${t.rejectedBy} is null and ${t.rejectedAt} is null and ${t.createdResourceMap} is not null and jsonb_typeof(${t.createdResourceMap}) = 'object' and octet_length(${t.createdResourceMap}::text) <= 16384) or (${t.status} = 'rejected' and ${t.rejectedBy} is not null and ${t.rejectedAt} is not null and ${t.rejectedAt} >= ${t.createdAt} and ${t.approvedBy} is null and ${t.approvedAt} is null and ${t.createdResourceMap} is null) or (${t.status} in ('pending','failed') and ${t.approvedBy} is null and ${t.approvedAt} is null and ${t.rejectedBy} is null and ${t.rejectedAt} is null and ${t.createdResourceMap} is null)`,
    ),
    index("proposals_workspace_id_idx").on(t.workspaceId, t.id),
    index("proposals_workspace_status_id_idx").on(
      t.workspaceId,
      t.status,
      t.id,
    ),
    index("proposals_target_idx").on(t.workspaceId, t.targetProjectId),
    index("proposals_creator_idx").on(t.createdBy),
    index("proposals_approver_idx").on(t.approvedBy),
    index("proposals_rejecter_idx").on(t.rejectedBy),
  ],
).enableRLS();

// Durable quota reservations, with no brief, output, key or token content.
export const aiGenerationAttempts = pgTable(
  "ai_generation_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    provider: text("provider", { enum: ["mock", "gemini"] }).notNull(),
    model: varchar("model", { length: 120 }).notNull(),
    status: text("status", {
      enum: ["reserved", "succeeded", "failed"],
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true, mode: "date" }),
    errorCode: varchar("error_code", { length: 64 }),
  },
  (t) => [
    check(
      "generation_status_valid",
      sql`${t.status} in ('reserved','succeeded','failed')`,
    ),
    check(
      "generation_provider_valid",
      sql`${t.provider} in ('mock','gemini') and ${t.model} ~ '^[a-z0-9][a-z0-9._-]{0,119}$'`,
    ),
    check(
      "generation_lease_valid",
      sql`${t.expiresAt} > ${t.createdAt} and ${t.expiresAt} <= ${t.createdAt} + interval '120 seconds'`,
    ),
    check(
      "generation_result_valid",
      sql`(${t.status}='reserved' and ${t.finishedAt} is null and ${t.errorCode} is null) or (${t.status}='succeeded' and ${t.finishedAt} >= ${t.createdAt} and ${t.finishedAt} is not null and ${t.errorCode} is null) or (${t.status}='failed' and ${t.finishedAt} >= ${t.createdAt} and ${t.finishedAt} is not null and ${t.errorCode} ~ '^[A-Z_]{1,64}$' and ${t.errorCode} is not null)`,
    ),
    uniqueIndex("generation_one_reserved_workspace_idx")
      .on(t.workspaceId)
      .where(sql`${t.status} = 'reserved'`),
    index("generation_workspace_created_idx").on(t.workspaceId, t.createdAt),
    index("generation_workspace_actor_created_idx").on(
      t.workspaceId,
      t.actorUserId,
      t.createdAt,
    ),
    index("generation_actor_idx").on(t.actorUserId),
  ],
).enableRLS();

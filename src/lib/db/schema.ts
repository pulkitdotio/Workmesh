import { sql } from "drizzle-orm";
import {
  check,
  vector,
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

export const embeddingAttempts = pgTable(
  "embedding_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    kind: text("kind", { enum: ["index", "search"] }).notNull(),
    documentId: uuid("document_id"),
    contentVersion: integer("content_version"),
    contentHash: varchar("content_hash", { length: 64 }),
    provider: text("provider", { enum: ["mock", "gemini"] }).notNull(),
    model: varchar("model", { length: 120 }).notNull(),
    space: varchar("space", { length: 200 }).notNull(),
    units: integer("units").notNull(),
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
    uniqueIndex("embedding_workspace_id_unique").on(t.workspaceId, t.id),
    uniqueIndex("embedding_one_reserved_workspace_idx")
      .on(t.workspaceId)
      .where(sql`${t.status}='reserved'`),
    index("embedding_workspace_created_idx").on(t.workspaceId, t.createdAt),
    index("embedding_actor_created_idx").on(t.actorUserId, t.createdAt),
    check(
      "embedding_kind_valid",
      sql`(${t.kind}='search' and ${t.documentId} is null and ${t.contentVersion} is null and ${t.contentHash} is null and ${t.units}=1) or (${t.kind}='index' and ${t.documentId} is not null and ${t.contentVersion} is not null and ${t.contentHash} is not null and ${t.contentVersion}>=1 and ${t.contentHash} ~ '^[0-9a-f]{64}$')`,
    ),
    check(
      "embedding_provider_valid",
      sql`((${t.provider}='mock' and ${t.model}='mock-token-hash-v1') or (${t.provider}='gemini' and ${t.model}='gemini-embedding-001')) and ${t.space}=${t.provider}||':'||${t.model}||':768:retrieval-v1:l2-v1'`,
    ),
    check("embedding_units_valid", sql`${t.units} between 1 and 32`),
    check(
      "embedding_lease_valid",
      sql`${t.expiresAt}>${t.createdAt} and ${t.expiresAt}<=${t.createdAt}+interval '120 seconds'`,
    ),
    check(
      "embedding_result_valid",
      sql`(${t.status}='reserved' and ${t.finishedAt} is null and ${t.errorCode} is null) or (${t.status}='succeeded' and ${t.finishedAt} is not null and ${t.errorCode} is null) or (${t.status}='failed' and ${t.finishedAt} is not null and ${t.errorCode} is not null and ${t.errorCode} ~ '^[A-Z_]{1,64}$')`,
    ),
  ],
).enableRLS();

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    projectId: uuid("project_id"),
    title: varchar("title", { length: 180 }).notNull(),
    body: text("body").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    contentHash: varchar("content_hash", { length: 64 }).notNull(),
    contentVersion: integer("content_version").notNull().default(1),
    indexStatus: text("index_status", {
      enum: ["pending", "indexing", "indexed", "failed"],
    })
      .notNull()
      .default("pending"),
    indexErrorCode: varchar("index_error_code", { length: 64 }),
    indexToken: uuid("index_token"),
    indexLeaseExpiresAt: timestamp("index_lease_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    indexedToken: uuid("indexed_token"),
    indexProvider: text("index_provider", { enum: ["mock", "gemini"] }),
    indexModel: varchar("index_model", { length: 120 }),
    indexSpace: varchar("index_space", { length: 200 }),
    chunkerVersion: varchar("chunker_version", { length: 40 }),
    indexedChunkCount: integer("indexed_chunk_count").notNull().default(0),
    indexedAt: timestamp("indexed_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("documents_workspace_id_unique").on(t.workspaceId, t.id),
    uniqueIndex("documents_version_unique").on(
      t.workspaceId,
      t.id,
      t.contentVersion,
      t.contentHash,
    ),
    index("documents_workspace_id_idx").on(t.workspaceId, t.id),
    index("documents_project_idx").on(t.workspaceId, t.projectId),
    index("documents_creator_idx").on(t.createdBy),
    index("documents_updater_idx").on(t.updatedBy),
    index("documents_active_token_idx").on(t.workspaceId, t.indexToken),
    index("documents_indexed_token_idx").on(t.workspaceId, t.indexedToken),
    foreignKey({
      name: "documents_project_scope_fk",
      columns: [t.workspaceId, t.projectId],
      foreignColumns: [projects.workspaceId, projects.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "documents_active_attempt_fk",
      columns: [t.workspaceId, t.indexToken],
      foreignColumns: [embeddingAttempts.workspaceId, embeddingAttempts.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "documents_indexed_attempt_fk",
      columns: [t.workspaceId, t.indexedToken],
      foreignColumns: [embeddingAttempts.workspaceId, embeddingAttempts.id],
    }).onDelete("restrict"),
    check(
      "documents_title_valid",
      sql`length(btrim(${t.title})) between 1 and 180`,
    ),
    check(
      "documents_body_valid",
      sql`length(btrim(${t.body})) between 1 and 20000 and octet_length(${t.body})<=40000`,
    ),
    check(
      "documents_hash_valid",
      sql`${t.contentHash}=encode(sha256(convert_to(${t.body},'UTF8')),'hex') and ${t.contentVersion}>=1`,
    ),
    check(
      "documents_index_profile_valid",
      sql`(${t.indexProvider} is null and ${t.indexModel} is null and ${t.indexSpace} is null and ${t.chunkerVersion} is null) or (${t.indexProvider} is not null and ${t.indexModel} is not null and ${t.indexSpace} is not null and ${t.chunkerVersion} is not null and ((${t.indexProvider}='mock' and ${t.indexModel}='mock-token-hash-v1') or (${t.indexProvider}='gemini' and ${t.indexModel}='gemini-embedding-001')) and ${t.indexSpace}=${t.indexProvider}||':'||${t.indexModel}||':768:retrieval-v1:l2-v1' and ${t.chunkerVersion}='paragraph-v1')`,
    ),
    check(
      "documents_index_state_valid",
      sql`
    (${t.indexStatus}='pending' and ${t.indexErrorCode} is null and ${t.indexToken} is null and ${t.indexLeaseExpiresAt} is null and ${t.indexedToken} is null and ${t.indexedAt} is null and ${t.indexedChunkCount}=0 and ${t.indexProvider} is null) or
    (${t.indexStatus}='indexing' and ${t.indexErrorCode} is null and ${t.indexToken} is not null and ${t.indexLeaseExpiresAt} is not null and ${t.indexedToken} is null and ${t.indexedAt} is null and ${t.indexedChunkCount}=0 and ${t.indexProvider} is not null) or
    (${t.indexStatus}='indexed' and ${t.indexErrorCode} is null and ${t.indexToken} is null and ${t.indexLeaseExpiresAt} is null and ${t.indexedToken} is not null and ${t.indexedAt} is not null and ${t.indexedChunkCount} between 1 and 32 and ${t.indexProvider} is not null) or
    (${t.indexStatus}='failed' and ${t.indexErrorCode} is not null and ${t.indexErrorCode} ~ '^[A-Z_]{1,64}$' and ${t.indexToken} is null and ${t.indexLeaseExpiresAt} is null and ${t.indexedToken} is null and ${t.indexedAt} is null and ${t.indexedChunkCount}=0)`,
    ),
  ],
).enableRLS();

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id").notNull(),
    documentId: uuid("document_id").notNull(),
    documentVersion: integer("document_version").notNull(),
    documentHash: varchar("document_hash", { length: 64 }).notNull(),
    indexId: uuid("index_id").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    chunkText: text("chunk_text").notNull(),
    contentHash: varchar("content_hash", { length: 64 }).notNull(),
    embedding: vector("embedding", { dimensions: 768 }).notNull(),
    embeddingProvider: text("embedding_provider", {
      enum: ["mock", "gemini"],
    }).notNull(),
    embeddingModel: varchar("embedding_model", { length: 120 }).notNull(),
    embeddingSpace: varchar("embedding_space", { length: 200 }).notNull(),
    dimensions: integer("dimensions").notNull().default(768),
    chunkerVersion: varchar("chunker_version", { length: 40 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "chunks_document_version_fk",
      columns: [t.workspaceId, t.documentId, t.documentVersion, t.documentHash],
      foreignColumns: [
        documents.workspaceId,
        documents.id,
        documents.contentVersion,
        documents.contentHash,
      ],
    }).onDelete("cascade"),
    foreignKey({
      name: "chunks_attempt_scope_fk",
      columns: [t.workspaceId, t.indexId],
      foreignColumns: [embeddingAttempts.workspaceId, embeddingAttempts.id],
    }).onDelete("restrict"),
    uniqueIndex("chunks_version_index_unique").on(
      t.documentId,
      t.documentVersion,
      t.chunkIndex,
    ),
    index("chunks_workspace_document_idx").on(t.workspaceId, t.documentId),
    index("chunks_attempt_idx").on(t.workspaceId, t.indexId),
    check(
      "chunks_text_valid",
      sql`length(btrim(${t.chunkText})) between 1 and 900 and octet_length(${t.chunkText})<=1800 and ${t.chunkIndex} between 0 and 31`,
    ),
    check(
      "chunks_hash_valid",
      sql`${t.contentHash}=encode(sha256(convert_to(${t.chunkText},'UTF8')),'hex')`,
    ),
    check(
      "chunks_vector_valid",
      sql`${t.dimensions}=768 and extensions.vector_dims(${t.embedding})=768 and extensions.vector_norm(${t.embedding}) between 0.999 and 1.001`,
    ),
    check(
      "chunks_profile_valid",
      sql`((${t.embeddingProvider}='mock' and ${t.embeddingModel}='mock-token-hash-v1') or (${t.embeddingProvider}='gemini' and ${t.embeddingModel}='gemini-embedding-001')) and ${t.embeddingSpace}=${t.embeddingProvider}||':'||${t.embeddingModel}||':768:retrieval-v1:l2-v1' and ${t.chunkerVersion}='paragraph-v1'`,
    ),
  ],
).enableRLS();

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
    operation: text("operation", { enum: ["plan", "health", "ask"] })
      .notNull()
      .default("plan"),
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
      "generation_operation_valid",
      sql`${t.operation} in ('plan','health','ask')`,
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

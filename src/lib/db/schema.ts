import { sql } from "drizzle-orm";
import {
  check,
  index,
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
  },
  (t) => [
    check(
      "workspaces_name_nonempty",
      sql`length(btrim(${t.name})) between 1 and 120`,
    ),
    index("workspaces_created_by_idx").on(t.createdBy),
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

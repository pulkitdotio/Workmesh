import nextEnv from "@next/env";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import {
  connectionOptions,
  ConnectionConfigError,
  migrationTarget,
} from "../src/lib/db/connection";

const tables = [
  "profiles",
  "workspaces",
  "workspace_memberships",
  "audit_events",
  "workspace_invitations",
  "projects",
  "tasks",
  "task_comments",
  "task_dependencies",
  "plan_proposals",
  "ai_generation_attempts",
  "documents",
  "document_chunks",
  "embedding_attempts",
];
const requiredConstraints = [
  "documents_workspace_id_workspaces_id_fk",
  "documents_created_by_profiles_user_id_fk",
  "documents_updated_by_profiles_user_id_fk",
  "documents_project_scope_fk",
  "documents_active_attempt_fk",
  "documents_indexed_attempt_fk",
  "documents_title_valid",
  "documents_body_valid",
  "documents_hash_valid",
  "documents_index_profile_valid",
  "documents_index_state_valid",
  "chunks_document_version_fk",
  "chunks_attempt_scope_fk",
  "chunks_text_valid",
  "chunks_hash_valid",
  "chunks_vector_valid",
  "chunks_profile_valid",
  "embedding_attempts_workspace_id_workspaces_id_fk",
  "embedding_attempts_actor_user_id_profiles_user_id_fk",
  "embedding_kind_valid",
  "embedding_provider_valid",
  "embedding_units_valid",
  "embedding_lease_valid",
  "embedding_result_valid",
  "profiles_user_id_users_id_fk",
  "memberships_role_valid",
  "workspaces_owner_required",
  "memberships_owner_required",
  "workspaces_name_nonempty",
  "audit_actor_type_valid",
  "audit_metadata_object",
  "invitations_role_valid",
  "invitations_hash_valid",
  "invitations_uses_valid",
  "invitations_expiry_valid",
  "workspace_invitations_workspace_id_workspaces_id_fk",
  "workspace_invitations_created_by_profiles_user_id_fk",
  "projects_workspace_id_workspaces_id_fk",
  "projects_created_by_profiles_user_id_fk",
  "tasks_project_scope_fk",
  "tasks_assignee_membership_fk",
  "tasks_created_by_profiles_user_id_fk",
  "comments_task_scope_fk",
  "task_comments_author_id_profiles_user_id_fk",
  "projects_name_valid",
  "projects_description_valid",
  "projects_status_valid",
  "tasks_title_valid",
  "tasks_description_valid",
  "tasks_status_valid",
  "tasks_priority_valid",
  "tasks_completion_valid",
  "comments_body_valid",
  "dependencies_no_self",
  "dependencies_prerequisite_scope_fk",
  "dependencies_dependent_scope_fk",
  "task_dependencies_created_by_profiles_user_id_fk",
  "plan_proposals_workspace_id_workspaces_id_fk",
  "plan_proposals_created_by_profiles_user_id_fk",
  "plan_proposals_approved_by_profiles_user_id_fk",
  "plan_proposals_rejected_by_profiles_user_id_fk",
  "proposals_target_scope_fk",
  "proposals_new_project_only",
  "proposals_brief_valid",
  "proposals_status_valid",
  "proposals_provider_valid",
  "proposals_versions_valid",
  "proposals_plan_valid",
  "proposals_decision_valid",
  "ai_generation_attempts_workspace_id_workspaces_id_fk",
  "ai_generation_attempts_actor_user_id_profiles_user_id_fk",
  "generation_status_valid",
  "generation_operation_valid",
  "generation_provider_valid",
  "generation_lease_valid",
  "generation_result_valid",
];
const requiredIndexes = [
  "embedding_workspace_id_unique",
  "embedding_one_reserved_workspace_idx",
  "embedding_workspace_created_idx",
  "embedding_actor_created_idx",
  "documents_workspace_id_unique",
  "documents_version_unique",
  "documents_workspace_id_idx",
  "documents_project_idx",
  "documents_creator_idx",
  "documents_updater_idx",
  "documents_active_token_idx",
  "documents_indexed_token_idx",
  "chunks_version_index_unique",
  "chunks_workspace_document_idx",
  "chunks_attempt_idx",
  "memberships_workspace_user_unique",
  "memberships_one_owner_unique",
  "memberships_user_workspace_idx",
  "audit_workspace_created_idx",
  "workspaces_created_by_idx",
  "invitations_token_hash_unique",
  "invitations_workspace_id_idx",
  "invitations_created_by_idx",
  "projects_workspace_id_unique",
  "projects_workspace_updated_idx",
  "projects_workspace_status_id_idx",
  "projects_created_by_idx",
  "tasks_scope_id_unique",
  "tasks_scope_status_due_idx",
  "tasks_scope_priority_id_idx",
  "tasks_assignee_status_idx",
  "tasks_created_by_idx",
  "comments_scope_created_idx",
  "comments_author_idx",
  "dependencies_edge_unique",
  "dependencies_outgoing_idx",
  "dependencies_incoming_idx",
  "dependencies_scope_id_idx",
  "dependencies_created_by_idx",
  "proposals_workspace_id_idx",
  "proposals_workspace_status_id_idx",
  "proposals_target_idx",
  "proposals_creator_idx",
  "proposals_approver_idx",
  "proposals_rejecter_idx",
  "generation_one_reserved_workspace_idx",
  "generation_workspace_created_idx",
  "generation_workspace_actor_created_idx",
  "generation_actor_idx",
];
nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

async function main() {
  const command = process.argv[2];
  if (!["inspect", "migrate", "verify"].includes(command ?? ""))
    throw new ConnectionConfigError(
      "Use db:inspect, db:migrate -- --apply, or db:verify.",
    );
  const target = migrationTarget(process.env);
  console.log(
    JSON.stringify({
      targetMatchesAuthProject: true,
      migrationMode: target.mode,
      database: "postgres",
      tlsVerification: true,
    }),
  );
  const client = new Client(connectionOptions(target.url, true));
  client.on("error", () => {
    /* never emit raw connection details */
  });
  await client.connect();
  try {
    if (command === "migrate")
      await client.query("select pg_advisory_lock(91724001)");
    const auth = await client.query(
      "select to_regclass('auth.users')::oid as oid",
    );
    if (!auth.rows[0]?.oid)
      throw new ConnectionConfigError(
        "Expected Supabase auth.users is missing; refusing migration.",
      );
    const local = readMigrationFiles({ migrationsFolder: "drizzle" });
    const journal = await client.query(
      "select to_regclass('drizzle.__drizzle_migrations') as journal",
    );
    const applied = journal.rows[0]?.journal
      ? (
          await client.query(
            "select hash, created_at from drizzle.__drizzle_migrations order by created_at, id",
          )
        ).rows
      : [];
    if (
      applied.length > local.length ||
      applied.some(
        (row, i) =>
          row.hash !== local[i]?.hash ||
          String(row.created_at) !== String(local[i]?.folderMillis),
      )
    )
      throw new ConnectionConfigError(
        "Migration history differs from local reviewed files; refusing changes.",
      );
    const existing = await client.query(
      "select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=any($1::text[])",
      [tables],
    );
    if (!applied.length && existing.rowCount)
      throw new ConnectionConfigError(
        "Phase 1 table names already exist without this migration history; refusing to overwrite them.",
      );
    console.log(
      JSON.stringify({
        appliedMigrations: applied.length,
        pendingMigrations: local.length - applied.length,
        migrationHashes: local.map(({ hash }) => hash),
      }),
    );
    if (command === "migrate") {
      if (!process.argv.includes("--apply"))
        throw new ConnectionConfigError(
          "No changes applied. Review drizzle/*.sql and db:inspect, then pass --apply deliberately.",
        );
      await migrate(drizzle(client), { migrationsFolder: "drizzle" });
      const after = await client.query(
        "select to_regclass('auth.users')::oid as oid",
      );
      if (after.rows[0]?.oid !== auth.rows[0]?.oid)
        throw new ConnectionConfigError(
          "Auth relation identity changed unexpectedly; stop and investigate.",
        );
      console.log(
        "Reviewed migrations applied; existing auth.users relation identity preserved.",
      );
    }
    if (command === "verify" || command === "migrate") {
      const states = await client.query(
        `select c.relname, c.relrowsecurity,
        exists(select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as has_policy,
        has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_access,
        has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as authenticated_access
        from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=any($1::text[])`,
        [tables],
      );
      const constraints = await client.query(
        "select conname from pg_constraint where connamespace='public'::regnamespace and conname=any($1::text[])",
        [requiredConstraints],
      );
      const indexes = await client.query(
        "select indexname from pg_indexes where schemaname='public' and indexname=any($1::text[])",
        [requiredIndexes],
      );
      const functions = await client.query(
        "select p.proname, has_function_privilege('anon',p.oid,'EXECUTE') as anon_access, has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_access from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any($1::text[])",
        [
          [
            "ai_work_assert_owner",
            "ai_work_check_owner",
            "ai_work_immutable_identity",
            "ai_work_invitation_identity",
            "ai_work_item_identity",
            "ai_dependency_identity",
            "ai_proposal_identity",
            "ai_generation_identity",
            "ai_document_identity",
            "ai_embedding_identity",
          ],
        ],
      );
      const vector = await client.query(
        "select e.extversion,n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='vector'",
      );
      const vectorColumn = await client.query(
        "select a.atttypmod,t.typname,n.nspname from pg_attribute a join pg_type t on t.oid=a.atttypid join pg_namespace n on n.oid=t.typnamespace where a.attrelid='public.document_chunks'::regclass and a.attname='embedding'",
      );
      const safe =
        vector.rows[0]?.nspname === "extensions" &&
        vectorColumn.rows[0]?.atttypmod === 768 &&
        vectorColumn.rows[0]?.typname === "vector" &&
        vectorColumn.rows[0]?.nspname === "extensions" &&
        states.rowCount === tables.length &&
        states.rows.every(
          (r) =>
            r.relrowsecurity &&
            !r.has_policy &&
            !r.anon_access &&
            !r.authenticated_access,
        ) &&
        constraints.rowCount === requiredConstraints.length &&
        indexes.rowCount === requiredIndexes.length &&
        functions.rowCount === 10 &&
        functions.rows.every((r) => !r.anon_access && !r.authenticated_access);
      if (!safe)
        throw new ConnectionConfigError(
          "Database verification failed: expected constraints, indexes, RLS, or effective role privileges differ. No private values displayed.",
        );
      console.log(
        "Verified fourteen tables, vector(768) in extensions, required constraints/indexes, RLS default deny, and effective anon/authenticated table/function privileges.",
      );
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  // Whitelist our static errors. Driver errors may contain URLs, SQL, and passwords.
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
  const reasons: Record<string, string> = {
    ENOTFOUND: "Database DNS lookup failed.",
    ECONNREFUSED: "Database connection was refused.",
    ETIMEDOUT: "Database connection timed out.",
    ENETUNREACH: "Database network is unreachable.",
    SELF_SIGNED_CERT_IN_CHAIN:
      "Database TLS chain requires a trusted CA certificate.",
    DEPTH_ZERO_SELF_SIGNED_CERT:
      "Database TLS certificate requires a trusted CA certificate.",
    CERT_HAS_EXPIRED: "Database TLS certificate has expired.",
    "28P01":
      "Database authentication failed; check the database password and pooler username.",
    "3D000": "The configured database does not exist.",
    "42501": "Database role has insufficient privileges for this command.",
  };
  console.error(
    error instanceof ConnectionConfigError
      ? error.message
      : (reasons[code] ??
          "Database command failed. Check the configured URI, password, DNS/IPv4 connectivity, TLS trust, and project availability. No credentials or raw database error displayed."),
  );
  process.exitCode = 1;
});

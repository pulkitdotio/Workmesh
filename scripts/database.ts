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
];
const requiredConstraints = [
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
        "select indexname from pg_indexes where schemaname='public' and indexname in ('memberships_workspace_user_unique','memberships_one_owner_unique','memberships_user_workspace_idx','audit_workspace_created_idx','workspaces_created_by_idx','invitations_token_hash_unique','invitations_workspace_id_idx','invitations_created_by_idx')",
      );
      const functions = await client.query(
        "select p.proname, has_function_privilege('anon',p.oid,'EXECUTE') as anon_access, has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_access from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any($1::text[])",
        [
          [
            "ai_work_assert_owner",
            "ai_work_check_owner",
            "ai_work_immutable_identity",
            "ai_work_invitation_identity",
          ],
        ],
      );
      const safe =
        states.rowCount === tables.length &&
        states.rows.every(
          (r) =>
            r.relrowsecurity &&
            !r.has_policy &&
            !r.anon_access &&
            !r.authenticated_access,
        ) &&
        constraints.rowCount === requiredConstraints.length &&
        indexes.rowCount === 8 &&
        functions.rowCount === 4 &&
        functions.rows.every((r) => !r.anon_access && !r.authenticated_access);
      if (!safe)
        throw new ConnectionConfigError(
          "Database verification failed: expected constraints, indexes, RLS, or effective role privileges differ. No private values displayed.",
        );
      console.log(
        "Verified five tables, required constraints/indexes, RLS default deny, and effective anon/authenticated table/function privileges.",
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

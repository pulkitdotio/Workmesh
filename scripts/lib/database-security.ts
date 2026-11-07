// Catalog-only inspection: no tenant contents, credentials or Auth records.
export const applicationTables = [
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
] as const;
const functions = new Map([
  ["ai_work_assert_owner(uuid)", true],
  ["ai_work_check_owner()", true],
  ["ai_work_immutable_identity()", false],
  ["ai_work_invitation_identity()", false],
  ["ai_work_item_identity()", false],
  ["ai_dependency_identity()", false],
  ["ai_proposal_identity()", false],
  ["ai_generation_identity()", false],
  ["ai_document_identity()", false],
  ["ai_embedding_identity()", false],
]);
type Row = Record<string, unknown>;
type CatalogQuery = (text: string) => Promise<{ rows: Row[] }>;

export async function inspectPublicSecurity(query: CatalogQuery) {
  const relations = await query(`select c.relname,c.relkind,c.relrowsecurity,
    exists(select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as has_policy,
    has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES') as anon_access,
    has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES') as authenticated_access
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p','v','m','f')
    and not exists(select 1 from pg_depend d where d.classid='pg_class'::regclass and d.objid=c.oid and d.deptype='e')`);
  const routines =
    await query(`select p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as signature,p.prosecdef,p.proconfig,p.prokind,
    has_function_privilege('anon',p.oid,'EXECUTE') as anon_access,
    has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_access
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
    and not exists(select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')`);
  const integrity = await query(`select
    (select count(*)::int from pg_constraint where connamespace='public'::regnamespace and not convalidated) as unvalidated,
    (select count(*)::int from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and t.tgenabled<>'O') as altered_triggers`);
  const safe =
    relations.rows.length === applicationTables.length &&
    relations.rows.every(
      (r) =>
        (applicationTables as readonly unknown[]).includes(r.relname) &&
        r.relkind === "r" &&
        r.relrowsecurity === true &&
        !r.has_policy &&
        !r.anon_access &&
        !r.authenticated_access,
    ) &&
    routines.rows.length === functions.size &&
    routines.rows.every(
      (r) =>
        functions.has(String(r.signature)) &&
        functions.get(String(r.signature)) === r.prosecdef &&
        r.prokind === "f" &&
        Array.isArray(r.proconfig) &&
        r.proconfig.includes("search_path=pg_catalog") &&
        !r.anon_access &&
        !r.authenticated_access,
    ) &&
    integrity.rows[0]?.unvalidated === 0 &&
    integrity.rows[0]?.altered_triggers === 0;
  return {
    safe,
    tables: relations.rows.length,
    routines: routines.rows.length,
    definers: routines.rows.filter((r) => r.prosecdef).length,
  };
}

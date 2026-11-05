# Database setup and verification

Phase 1 uses the existing Supabase project. No second hosted project or paid network add-on is needed. Never commit a connection URI, password, admin key or access token.

## Connections

In the project's **Connect** dialog, copy the exact hostname and username from **Transaction pooler** (port 6543) into private `DATABASE_URL`. For migrations, copy **Session pooler** (port 5432) into private `DATABASE_MIGRATION_URL`. Session pooling works over IPv4, including this Windows machine. A direct port-5432 URI is also supported for migrations when IPv6 connectivity exists. Do not infer a pooler hostname from the region.

Percent-encode the password portion, preserving the host, username and remaining URI. For example, `#` becomes `%23`, `?` becomes `%3F`, `/` becomes `%2F`, and literal square brackets become `%5B`/`%5D`. Remove example placeholder brackets rather than treating them as part of a real password. Do this privately; never paste the original or encoded URI into chat or logs.

Application queries use `pg` through Drizzle's `node-postgres` driver. The pool is lazy, reused per warm process, and capped at one connection. Queries are unnamed (no named prepared statements), making them suitable for transaction pooling. Connection timeout is 8 seconds, statement timeout 8 seconds and query timeout 10 seconds. Migration limits are longer and use a dedicated single client. No Postgres.js pipelining is introduced.

For this run, the owner's existing `DATABASE_URL` is a **direct connection on port 5432** and works for the local persistent Node process. It was not replaced by tooling. `DATABASE_MIGRATION_URL` uses the **session pooler on port 5432**, with matching project identity. Use the transaction-pooler application URI before a future serverless deployment; the adapter already supports its unnamed-query, small-pool and TLS requirements. No serverless deployment is part of Phase 1.

Download the public CA through **Database Settings → SSL Configuration → Download Certificate** and save it as `config/prod-ca-2021.crt`. This is a public trust anchor, not a private key. Certificate and hostname verification stay enabled; SSL parameters that could override driver settings are stripped from copied URIs. The certificate supplied for this run has DER SHA-256 `807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa` and expires 2031-04-26. Replace it from the dashboard when Supabase rotates its CA. Do not obtain a trust anchor from an unverified server handshake or disable TLS validation.

Official guidance: [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [SSL verification](https://supabase.com/docs/guides/platform/ssl-enforcement), [pg TLS configuration](https://node-postgres.com/features/ssl).

## Reviewed migrations

```sh
npm run db:generate
npm run db:inspect
# Read pending drizzle/*.sql locally before applying.
npm run db:migrate -- --apply
npm run db:verify
```

Generation is offline and does not load a database credential. `drizzle.config.ts` deliberately has no `dbCredentials`; use the guarded runner, not `drizzle-kit push` or a reset. The runner verifies both connection targets match the configured Auth project and `postgres` database, rejects transaction-pool migration connections, refuses unmanaged existing Phase 1 table names, and checks recorded migration hashes. An advisory lock serializes migration runners. SQL execution uses Drizzle's transactional migrator. Failures print only whitelisted diagnostics.

- `0000_phase1_foundation.sql`: creates `profiles`, `workspaces`, `workspace_memberships`, `audit_events`, their constraints/indexes, and enables RLS. `auth.users` is referenced via a foreign key; it is neither created nor altered.
- `0001_phase1_privileges_and_owner.sql`: revokes ordinary Data API table privileges, adds deferred ownership constraint triggers, immutable workspace/membership identity triggers, and restricted trigger functions.

Both files were applied to the configured development project on 2026-11-05. The verifier checked effective inherited table/function privileges for `anon` and `authenticated`, RLS/no-policy state, required constraints/indexes, and preservation of the existing `auth.users` relation identity. It does not assert external AI readiness or inspect personal Auth data.

## Integrity and authorization

All timestamps are `timestamptz`; keys are UUIDs. Memberships are unique per workspace/user. SQL checks constrain roles to owner/admin/member/viewer. A partial unique index permits at most one owner; deferred triggers require the creator's owner membership at transaction completion. Removing/demoting that owner, committing an orphan workspace, or changing immutable identity columns fails. Workspace insertion, owner membership, optional first profile and audit insertion occur in one transaction.

Workspace deletion cascades only its memberships/audit events. Profile references to Auth identities and workspace creators use restrictive deletion: deleting an Auth account with an application profile requires a deliberate future cleanup policy; this phase does not expose deletion/transfer APIs. Audit actors can become null if an otherwise unreferenced profile is deliberately removed. Ordinary users have no audit write/update/delete access.

**Data API:** RLS enabled with no policies, and table privileges revoked from PUBLIC/anon/authenticated. Browser and user-JWT Data API requests cannot read these tables or elevate roles. Trigger functions use fixed qualified names/search paths and are not executable by ordinary API roles.

**Backend Drizzle:** the configured database role can bypass RLS. Verified actor context, membership guards, and SQL predicates are the tenant boundary. A workspace role is never global. Inaccessible and absent resource IDs both return `NOT_FOUND`; insufficient permission for an actual member returns `FORBIDDEN`. Do not replace these checks with an RLS-only claim.

## Isolated integration tests

On Windows x64:

```sh
npm run test:integration:local
```

The optional runner downloads pinned portable PostgreSQL 17.11 binaries to ignored `.tmp/pg-tools` from `@embedded-postgres/windows-x64@17.11.0-beta.19`. It starts a new loopback-only cluster on port 55432 with a random password, creates `ai_work_os_test`, runs the six real integration cases and stops the server in `finally`. It installs no system service and never uses `DATABASE_URL`. Generated cluster files/logs remain ignored under `.tmp`. Keep port 55432 free. No portable PostgreSQL dependency is added to application installation or production.

Alternatively, provision a dedicated local database yourself and put this placeholder-shaped setting in ignored `.env.test.local`:

```dotenv
TEST_DATABASE_URL=postgresql://postgres:local-test-password@127.0.0.1:5433/ai_work_os_test
```

Then run `npm run test:integration`. The guard accepts only localhost/loopback and database names ending in `_test`, refuses the application URL, and never resets schemas or deletes existing data. A minimal `auth.users` reference table and ordinary roles are bootstrapped only in this isolated database. All test fixtures and temporary privilege changes roll back; migrations remain for reuse. Without a test URL, the separate command explicitly reports NOT RUN rather than presenting unit mocks as PostgreSQL proof.

Cases cover owner/audit creation, tenant scoping, duplicate/role/FK constraints, orphan/owner rejection, rollback after audit failure, actual ordinary-role read/elevation denial, RLS default-deny with temporary SELECT privileges inside rollback, account deletion restrictions and scoped cascades. Unit tests mock external boundaries separately; live Supabase tests exercise genuine identities without destructive cleanup.

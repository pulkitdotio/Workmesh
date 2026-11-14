import type { PoolConfig } from "pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export class ConnectionConfigError extends Error {
  constructor(
    message = "Database configuration is invalid. Use a PostgreSQL URI with a URL-encoded password.",
  ) {
    super(message);
    this.name = "ConnectionConfigError";
  }
}

export function parseConnection(value: string | undefined) {
  let url: URL;
  try {
    url = new URL(value ?? "");
  } catch {
    throw new ConnectionConfigError();
  }
  if (
    !/^postgres(ql)?:$/.test(url.protocol) ||
    !url.hostname ||
    !url.username ||
    url.hash
  )
    throw new ConnectionConfigError();
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const mode = local
    ? "local"
    : url.hostname.endsWith(".pooler.supabase.com")
      ? url.port === "6543"
        ? "transaction"
        : url.port === "5432"
          ? "session"
          : "unknown"
      : /^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname) &&
          (!url.port || url.port === "5432")
        ? "direct"
        : "unknown";
  return { url, local, mode } as const;
}

export function connectionOptions(
  value: string,
  migration = false,
): PoolConfig {
  const { url, local, mode } = parseConnection(value);
  if (!migration && process.env.VERCEL === "1") {
    let ref: string | undefined;
    try {
      const auth = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
      if (
        auth.protocol === "https:" &&
        /^[a-z0-9]+\.supabase\.co$/.test(auth.hostname)
      )
        ref = auth.hostname.split(".")[0];
    } catch {
      // A safe configuration error below never contains private values.
    }
    if (
      mode !== "transaction" ||
      !ref ||
      decodeURIComponent(url.username) !== `postgres.${ref}` ||
      url.pathname !== "/postgres"
    )
      throw new ConnectionConfigError(
        "Vercel requires the configured Supabase project's transaction pooler on port 6543.",
      );
  }
  // Explicit TLS configuration cannot be overridden by URI SSL parameters.
  for (const key of [
    "ssl",
    "sslmode",
    "sslcert",
    "sslkey",
    "sslrootcert",
    "uselibpqcompat",
  ])
    url.searchParams.delete(key);
  return {
    connectionString: url.toString(),
    ssl: local
      ? false
      : {
          rejectUnauthorized: true,
          ...(["transaction", "session", "direct"].includes(mode)
            ? {
                ca: readFileSync(
                  join(process.cwd(), "config", "prod-ca-2021.crt"),
                  "utf8",
                ),
              }
            : {}),
        },
    max: 1,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000,
    statement_timeout: migration ? 30000 : 8000,
    query_timeout: migration ? 35000 : 10000,
    allowExitOnIdle: true,
    // pg uses unnamed queries unless a statement name is supplied; no named prepares.
  };
}

export function migrationTarget(
  env: Readonly<Record<string, string | undefined>>,
) {
  const app = parseConnection(env.DATABASE_URL);
  const target = parseConnection(
    env.DATABASE_MIGRATION_URL ?? env.DATABASE_URL,
  );
  let ref: string | undefined;
  try {
    const auth = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (
      auth.protocol === "https:" &&
      /^[a-z0-9]+\.supabase\.co$/.test(auth.hostname)
    )
      ref = auth.hostname.split(".")[0];
  } catch {
    /* safe error below */
  }
  const matches = (url: URL) =>
    !!ref &&
    (url.hostname === `db.${ref}.supabase.co` ||
      (url.hostname.endsWith(".pooler.supabase.com") &&
        decodeURIComponent(url.username) === `postgres.${ref}`));
  if (
    !matches(app.url) ||
    !matches(target.url) ||
    app.url.pathname !== target.url.pathname ||
    target.url.pathname !== "/postgres"
  )
    throw new ConnectionConfigError(
      "Migration target must match the configured Supabase Auth project and application database; refusing to switch targets.",
    );
  if (!["direct", "session"].includes(target.mode))
    throw new ConnectionConfigError(
      "Migrations require a direct or Session pooler URI on port 5432. Set DATABASE_MIGRATION_URL; transaction pooling is not accepted.",
    );
  return {
    url: target.url.toString(),
    mode: target.mode,
    targetMatchesAuthProject: true,
  };
}

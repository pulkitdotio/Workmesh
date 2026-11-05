import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

export function loadTestEnvironment(admin = false) {
  if (!existsSync(".env.test.local")) return;
  const values = parseEnv(readFileSync(".env.test.local", "utf8"));
  const allowed = [
    "TEST_DATABASE_URL",
    "TEST_USER_A_ACCESS_TOKEN",
    "TEST_USER_B_ACCESS_TOKEN",
    "TEST_EXPIRED_ACCESS_TOKEN",
    "TEST_BASE_URL",
  ];
  if (admin)
    allowed.push(
      "SUPABASE_TEST_ADMIN_KEY",
      "SUPABASE_SECRET_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "SUPABASE_SERVICE_KEY",
      "SUPABASE_ADMIN_KEY",
    );
  for (const key of allowed)
    if (process.env[key] === undefined && values[key] !== undefined)
      process.env[key] = values[key];
}

import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { loadTestEnvironment } from "./lib/test-env";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment(); // Never imports the provisioning admin key from the test file.

async function main() {
  const token = process.env.TEST_EXPIRED_ACCESS_TOKEN;
  if (!token)
    throw new Error(
      "No genuine expiry fixture is configured. Run auth:test-setup first.",
    );
  const provenance = JSON.parse(
    await readFile(".local/auth-expiry.json", "utf8"),
  ) as { hash: string; verifiedAt: string; project: string; expiresAt: number };
  if (
    createHash("sha256").update(token).digest("hex") !== provenance.hash ||
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname !==
      provenance.project
  )
    throw new Error("Expiry fixture provenance does not match this project.");
  const expires = provenance.expiresAt * 1000 + 2000;
  if (Date.now() < expires && !process.argv.includes("--wait")) {
    console.error(
      "NOT RUN: the genuinely issued token has not expired. Run npm run test:expiry -- --wait to verify it after natural expiry; no global Auth configuration is changed.",
    );
    process.exitCode = 1;
    return;
  }
  while (Date.now() < expires) {
    const remaining = expires - Date.now();
    console.log(
      `Waiting for genuine token expiry: ${Math.ceil(remaining / 1000)} seconds remaining; no network request sent.`,
    );
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(remaining, 60000)),
    );
  }
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const result = await client.auth.getUser(token);
  if (!result.error || result.data.user)
    throw new Error("Expired token was unexpectedly accepted by Supabase.");
  const base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
  if (
    base.protocol !== "http:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
  )
    throw new Error("Expiry smoke only sends tokens to localhost.");
  for (const path of ["/api/me", "/api/workspaces"]) {
    const response = await fetch(new URL(path, base), {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json();
    if (response.status !== 401 || body.error?.code !== "UNAUTHENTICATED")
      throw new Error("Expired-token HTTP denial failed.");
  }
  await writeFile(
    ".local/expiry-result.json",
    JSON.stringify({
      passed: true,
      testedAt: new Date().toISOString(),
      fixtureVerifiedBeforeExpiry: provenance.verifiedAt,
      naturallyExpiredAt: new Date(provenance.expiresAt * 1000).toISOString(),
      supabaseRejected: true,
      httpMe: 401,
      httpWorkspaces: 401,
    }),
    { mode: 0o600 },
  );
  console.log(
    "PASS: an unchanged token previously issued and verified by this Supabase project expired naturally; Supabase and both authenticated HTTP endpoints now reject it. No admin key used.",
  );
}
main().catch(() => {
  console.error(
    "Live expiry test failed or fixture provenance is missing. No private values displayed; rerun auth:test-setup and check app availability.",
  );
  process.exitCode = 1;
});

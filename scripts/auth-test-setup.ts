import { createClient } from "@supabase/supabase-js";
import nextEnv from "@next/env";
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { z } from "zod";
import { migrationTarget } from "../src/lib/db/connection";
import { loadTestEnvironment } from "./lib/test-env";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment(true);
const marker = "ai_work_os_phase1";
const manifestPath = ".local/auth-test-users.json";
const userSchema = z.strictObject({
  email: z.email().endsWith("@example.test"),
  password: z.string().min(40),
  id: z.uuid().nullable(),
});
const manifestSchema = z.strictObject({
  version: z.literal(1),
  project: z.string(),
  users: z.tuple([userSchema, userSchema]),
});
type Manifest = z.infer<typeof manifestSchema>;

async function main() {
  if (process.env.NODE_ENV === "production")
    throw new Error("Development-only script; production execution refused.");
  const keyNames = [
    "SUPABASE_TEST_ADMIN_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SERVICE_KEY",
    "SUPABASE_ADMIN_KEY",
  ];
  const adminKey = keyNames.map((name) => process.env[name]).find(Boolean);
  if (!adminKey) {
    console.error(
      "NOT RUN: no connected Supabase Auth-admin tool or local admin credential is available. Add SUPABASE_TEST_ADMIN_KEY to ignored .env.test.local using this development project's Settings > API Keys > secret key (or legacy service_role key), then rerun npm run auth:test-setup. Never use a publishable key or paste the key in chat.",
    );
    process.exitCode = 1;
    return;
  }
  if (
    adminKey === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    adminKey.startsWith("sb_publishable_")
  )
    throw new Error("Publishable keys cannot provision Auth users.");
  let adminKeyShape = adminKey.startsWith("sb_secret_");
  if (!adminKeyShape) {
    try {
      adminKeyShape =
        JSON.parse(
          Buffer.from(adminKey.split(".")[1] ?? "", "base64url").toString(
            "utf8",
          ),
        ).role === "service_role";
    } catch {
      /* not an admin key */
    }
  }
  // This only rejects the wrong key type; the Admin API enforces actual authority.
  if (!adminKeyShape)
    throw new Error(
      "A server-side secret or legacy service_role key is required.",
    );
  const target = migrationTarget(process.env);
  if (!target.targetMatchesAuthProject)
    throw new Error("Project target mismatch.");
  const project = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname;
  for (const path of [manifestPath, ".env.test.local"]) {
    execFileSync(
      "git",
      [
        "-c",
        `safe.directory=${process.cwd().replaceAll("\\", "/")}`,
        "check-ignore",
        "-q",
        "--",
        path,
      ],
      { stdio: "ignore" },
    );
  }
  await mkdir(".local", { recursive: true, mode: 0o700 });
  let manifest: Manifest;
  if (existsSync(manifestPath))
    manifest = manifestSchema.parse(
      JSON.parse(await readFile(manifestPath, "utf8")),
    );
  else {
    const nonce = randomBytes(12).toString("hex");
    const user = (label: string) => ({
      email: `ai-work-os-phase1-${label}-${nonce}@example.test`,
      password: `${randomBytes(36).toString("base64url")}aA1!`,
      id: null,
    });
    manifest = { version: 1, project, users: [user("a"), user("b")] };
  }
  if (manifest.project !== project)
    throw new Error(
      "Local test identities belong to a different project; refusing to switch.",
    );
  async function save() {
    await writeFile(`${manifestPath}.tmp`, JSON.stringify(manifest), {
      mode: 0o600,
    });
    await rename(`${manifestPath}.tmp`, manifestPath);
  }
  await save(); // Persist random passwords before creation, so partial runs can recover.
  const options = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (async (input, init) => {
        try {
          return await fetch(input, {
            ...init,
            signal: AbortSignal.timeout(15000),
          });
        } catch {
          throw new Error("Auth service request failed.");
        }
      }) as typeof fetch,
    },
  };
  const admin = createClient(`https://${project}`, adminKey, options);
  const tokens: string[] = [];
  let expiryTokenToStore: string | undefined;
  for (let i = 0; i < 2; i++) {
    const fixture = manifest.users[i]!;
    if (!fixture.id) {
      const { data, error } = await admin.auth.admin.createUser({
        email: fixture.email,
        password: fixture.password,
        email_confirm: true,
        app_metadata: { test_fixture: marker },
        user_metadata: {
          display_name: `Test User ${i === 0 ? "A" : "B"}`,
          test_fixture: marker,
        },
      });
      if (
        error &&
        !["email_exists", "user_already_exists"].includes(error.code ?? "")
      )
        throw new Error(
          "Admin API provisioning failed. Verify this development project's admin credential and Auth settings.",
        );
      if (data.user) {
        fixture.id = data.user.id;
        await save();
      }
    }
    const auth = createClient(
      `https://${project}`,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      options,
    );
    const signedIn = await auth.auth.signInWithPassword({
      email: fixture.email,
      password: fixture.password,
    });
    if (signedIn.error || !signedIn.data.session)
      throw new Error(
        "Synthetic test sign-in failed; no existing user's password or confirmation was changed.",
      );
    const verified = await auth.auth.getUser(
      signedIn.data.session.access_token,
    );
    if (
      verified.error ||
      !verified.data.user ||
      (fixture.id && fixture.id !== verified.data.user.id)
    )
      throw new Error("Verified test identity mismatch.");
    const owned = await admin.auth.admin.getUserById(verified.data.user.id);
    if (
      owned.error ||
      owned.data.user.email !== fixture.email ||
      owned.data.user.app_metadata.test_fixture !== marker ||
      !owned.data.user.email_confirmed_at
    )
      throw new Error(
        "Identity is not this script's confirmed synthetic fixture; refusing to adopt or change it.",
      );
    fixture.id = verified.data.user.id;
    await save();
    tokens.push(signedIn.data.session.access_token);
    if (i === 0) {
      let expiryToken = process.env.TEST_EXPIRED_ACCESS_TOKEN;
      // Only attest a token while the real Auth service verifies it. Old attested
      // fixtures remain unchanged across repeat provisioning and token refreshes.
      if (!existsSync(".local/auth-expiry.json")) {
        if (expiryToken) {
          const prior = await auth.auth.getUser(expiryToken);
          if (prior.error || prior.data.user?.id !== fixture.id)
            expiryToken = undefined;
        }
        expiryToken ??= signedIn.data.session.access_token;
        expiryTokenToStore = expiryToken;
        const payload = JSON.parse(
          Buffer.from(expiryToken.split(".")[1]!, "base64url").toString("utf8"),
        ) as { exp: number };
        await writeFile(
          ".local/auth-expiry.json",
          JSON.stringify({
            hash: createHash("sha256").update(expiryToken).digest("hex"),
            verifiedAt: new Date().toISOString(),
            project,
            expiresAt: payload.exp,
          }),
          { mode: 0o600 },
        );
      }
    }
  }
  if (manifest.users[0].id === manifest.users[1].id)
    throw new Error("Two distinct test identities are required.");
  let existing = existsSync(".env.test.local")
    ? await readFile(".env.test.local", "utf8")
    : "";
  // Keep one genuinely issued token as an expiry fixture for a later run. Never forge JWTs.
  const expiryFixture =
    !expiryTokenToStore && /^TEST_EXPIRED_ACCESS_TOKEN=/m.test(existing)
      ? ""
      : `TEST_EXPIRED_ACCESS_TOKEN=${expiryTokenToStore ?? tokens[0]}\n`;
  existing = existing
    .split(/\r?\n/)
    .filter(
      (line) =>
        !/^TEST_USER_[AB]_ACCESS_TOKEN=/.test(line) &&
        !(expiryTokenToStore && /^TEST_EXPIRED_ACCESS_TOKEN=/.test(line)),
    )
    .join("\n")
    .trimEnd();
  await writeFile(
    ".env.test.local",
    `${existing}${existing ? "\n" : ""}TEST_USER_A_ACCESS_TOKEN=${tokens[0]}\nTEST_USER_B_ACCESS_TOKEN=${tokens[1]}\n${expiryFixture}`,
    { mode: 0o600 },
  );
  console.log(
    "Two confirmed synthetic test users provisioned/reused through the official Admin API and genuinely authenticated. Secrets are stored only in ignored local files; no email sent, users deleted, passwords reset, or global Auth settings changed. Run npm run test:live with the backend running.",
  );
}
main().catch((error: unknown) => {
  // Only errors authored here are safe; never display SDK/Zod/filesystem payloads.
  const safe = [
    "Development-only script; production execution refused.",
    "Publishable keys cannot provision Auth users.",
    "A server-side secret or legacy service_role key is required.",
    "Local test identities belong to a different project; refusing to switch.",
    "Admin API provisioning failed. Verify this development project's admin credential and Auth settings.",
    "Synthetic test sign-in failed; no existing user's password or confirmation was changed.",
    "Verified test identity mismatch.",
    "Identity is not this script's confirmed synthetic fixture; refusing to adopt or change it.",
  ];
  console.error(
    error instanceof Error && safe.includes(error.message)
      ? error.message
      : "Auth test setup failed safely. Check the development-project configuration, admin permissions and ignored local fixture files. No credentials or raw responses displayed.",
  );
  process.exitCode = 1;
});

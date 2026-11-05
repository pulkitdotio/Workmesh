import { createClient } from "@supabase/supabase-js";
import nextEnv from "@next/env";
import { createInterface } from "node:readline/promises";
import { readFile, writeFile } from "node:fs/promises";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });

async function password(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  const input = process.stdin;
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const done = () => {
      input.off("data", onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write("\n");
    };
    const onData = (chunk: Buffer) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") {
          done();
          reject(new Error("cancelled"));
          return;
        }
        if (char === "\r" || char === "\n") {
          done();
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    input.on("data", onData);
  });
}

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw new Error("tty required");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("configuration required");
  const identities: { id: string; token: string }[] = [];
  for (const label of ["A", "B"]) {
    const prompt = createInterface({
      input: process.stdin,
      output: process.stdout,
      historySize: 0,
    });
    const email = await prompt.question(`Dedicated test user ${label} email: `);
    prompt.close();
    const secret = await password(`User ${label} password (hidden): `);
    const client = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password: secret,
    });
    if (error || !data.session || !data.user) throw new Error("sign-in failed");
    identities.push({ id: data.user.id, token: data.session.access_token });
  }
  if (identities[0]!.id === identities[1]!.id)
    throw new Error("distinct users required");
  let existing = "";
  try {
    existing = await readFile(".env.test.local", "utf8");
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ))
      throw error;
  }
  const retained = existing
    .split(/\r?\n/)
    .filter((line) => !/^TEST_USER_[AB]_ACCESS_TOKEN=/.test(line))
    .join("\n")
    .trimEnd();
  await writeFile(
    ".env.test.local",
    `${retained}${retained ? "\n" : ""}TEST_USER_A_ACCESS_TOKEN=${identities[0]!.token}\nTEST_USER_B_ACCESS_TOKEN=${identities[1]!.token}\n`,
    { mode: 0o600 },
  );
  console.log(
    "Two users signed in; access tokens saved only to ignored .env.test.local. Passwords were not stored. Run the app, then npm run test:live.",
  );
}
main().catch(() => {
  console.error(
    "Test login did not finish. Use a normal interactive terminal, valid local Supabase configuration, and two distinct confirmed test accounts. No credentials displayed.",
  );
  process.exitCode = 1;
});

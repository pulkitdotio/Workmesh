import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const fixtureSchema = z.object({
  project: z.string(),
  users: z.tuple([
    z.object({
      email: z.email().endsWith("@example.test"),
      password: z.string().min(40),
      id: z.uuid(),
    }),
    z.object({
      email: z.email().endsWith("@example.test"),
      password: z.string().min(40),
      id: z.uuid(),
    }),
  ]),
});

// Read-only sign-in of the existing marked fixtures. No admin key or private-file
// mutation; passwords/tokens live only in memory for the test process.
export async function liveIdentities() {
  const fixture = fixtureSchema.parse(
    JSON.parse(await readFile(".local/auth-test-users.json", "utf8")),
  );
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  if (new URL(url).hostname !== fixture.project)
    throw new Error("Fixture project mismatch");
  const identities = [];
  for (const user of fixture.users) {
    const client = createClient(
      url,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: (input, init) =>
            fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
        },
      },
    );
    const result = await client.auth.signInWithPassword({
      email: user.email,
      password: user.password,
    });
    if (
      result.error ||
      !result.data.session ||
      result.data.user?.id !== user.id ||
      result.data.user.app_metadata.test_fixture !== "ai_work_os_phase1"
    )
      throw new Error("Synthetic fixture sign-in failed");
    identities.push({ id: user.id, token: result.data.session.access_token });
  }
  if (identities[0]!.id === identities[1]!.id)
    throw new Error("Two distinct fixtures required");
  return identities;
}

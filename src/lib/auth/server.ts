import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { getSupabaseConfig } from "@/lib/env";

async function cookieClient(): Promise<SupabaseClient> {
  const config = getSupabaseConfig();
  const store = await cookies();
  return createServerClient(config.url, config.publishableKey, {
    global: { fetch: authFetch },
    cookieOptions: { secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        // Route Handlers can write cookies. No catch that silently drops refreshes.
        values.forEach(({ name, value, options }) =>
          store.set(name, value, options),
        );
      },
    },
  });
}

const authFetch: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.any([
        ...(init?.signal ? [init.signal] : []),
        AbortSignal.timeout(8000),
      ]),
    });
  } catch {
    throw new Error("Authentication request failed.");
  }
};

function rejectAuthError(
  error: { name?: string; status?: number } | null | undefined,
) {
  if (!error) return;
  if (
    error.name === "AuthRetryableFetchError" ||
    (error.status !== undefined &&
      (error.status === 0 || error.status >= 500 || error.status === 429))
  )
    throw new ApiError("AUTH_UNAVAILABLE");
  throw new ApiError("UNAUTHENTICATED");
}

export async function authenticate(
  request: Request,
  options: { liveSession?: boolean } = {},
): Promise<AuthenticatedActor> {
  const authorization = request.headers.get("authorization");
  const method = authorization !== null ? "bearer" : "cookie";
  let token: string | undefined;
  if (authorization !== null) {
    const match = /^Bearer ([^\s,]+)$/i.exec(authorization);
    if (!match || authorization.length > 8192)
      throw new ApiError("UNAUTHENTICATED");
    token = match[1];
  } else if (!request.headers.get("cookie"))
    throw new ApiError("UNAUTHENTICATED");

  try {
    let client: SupabaseClient;
    if (method === "bearer") {
      const config = getSupabaseConfig();
      client = createClient(config.url, config.publishableKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: { fetch: authFetch },
      });
    } else client = await cookieClient();
    // getUser verifies with Supabase Auth; never trust getSession/user metadata.
    const { data, error } = await client.auth.getUser(token);
    rejectAuthError(error);
    if (!data.user || !z.uuid().safeParse(data.user.id).success)
      throw new ApiError("UNAUTHENTICATED");
    if (options.liveSession) {
      // Sensitive, potentially long-running AI reads additionally check logout.
      // Claims are inspected ONLY after trusted Auth verification; decoding alone
      // is never authentication. Cookie refresh may change the stored token.
      let checkedToken = token;
      if (!checkedToken) {
        const session = await client.auth.getSession();
        rejectAuthError(session.error);
        checkedToken = session.data.session?.access_token;
        if (!checkedToken) throw new ApiError("UNAUTHENTICATED");
        const verified = await client.auth.getUser(checkedToken);
        rejectAuthError(verified.error);
        if (verified.data.user?.id !== data.user.id)
          throw new ApiError("UNAUTHENTICATED");
      }
      let claims: unknown;
      try {
        claims = JSON.parse(
          Buffer.from(checkedToken.split(".")[1]!, "base64url").toString(
            "utf8",
          ),
        );
      } catch {
        throw new ApiError("UNAUTHENTICATED");
      }
      const parsed = z
        .object({
          sub: z.uuid(),
          session_id: z.uuid(),
          exp: z.number().int().positive(),
        })
        .safeParse(claims);
      if (!parsed.success || parsed.data.sub !== data.user.id)
        throw new ApiError("UNAUTHENTICATED");
      const [{ getDatabase }, { sql }] = await Promise.all([
        import("@/lib/db/client"),
        import("drizzle-orm"),
      ]);
      const result = await getDatabase().execute(
        sql`select exists(select 1 from auth.sessions where id=${parsed.data.session_id}::uuid and user_id=${data.user.id}::uuid and (not_after is null or not_after>clock_timestamp()) and to_timestamp(${parsed.data.exp})>clock_timestamp()) as alive`,
      );
      if (result.rows[0]?.alive !== true) throw new ApiError("UNAUTHENTICATED");
    }
    return Object.freeze({
      userId: data.user.id,
      method,
    }) as AuthenticatedActor;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("AUTH_UNAVAILABLE");
  }
}

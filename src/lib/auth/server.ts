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

export async function authenticate(
  request: Request,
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
    if (error) {
      if (
        error.name === "AuthRetryableFetchError" ||
        (error.status !== undefined &&
          (error.status === 0 || error.status >= 500 || error.status === 429))
      )
        throw new ApiError("AUTH_UNAVAILABLE");
      throw new ApiError("UNAUTHENTICATED");
    }
    if (!data.user || !z.uuid().safeParse(data.user.id).success)
      throw new ApiError("UNAUTHENTICATED");
    return Object.freeze({
      userId: data.user.id,
      method,
    }) as AuthenticatedActor;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("AUTH_UNAVAILABLE");
  }
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/** One official browser session transport. Application requests use its bearer JWT. */
export function browserAuth() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Sign-in is temporarily unavailable.");
    client = createClient(url, key, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            signal: AbortSignal.any([
              ...(init?.signal ? [init.signal] : []),
              AbortSignal.timeout(15000),
            ]),
          }),
      },
    });
  }
  return client;
}

export function safeReturnTo(value: string | null | undefined) {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\r\n]/.test(value)
  )
    return "/app";
  try {
    const url = new URL(value, "https://local.invalid");
    if (
      url.origin !== "https://local.invalid" ||
      !(url.pathname === "/app" || url.pathname.startsWith("/app/"))
    )
      return "/app";
    // Destinations carry route context only, never Auth codes, tokens or arbitrary queries.
    return url.pathname;
  } catch {
    return "/app";
  }
}

export function authMessage(code: string | undefined) {
  const messages: Record<string, string> = {
    invalid_credentials: "The email or password is incorrect.",
    email_not_confirmed: "Confirm your email before signing in.",
    user_already_exists: "An account already uses this email. Try signing in.",
    weak_password: "Choose a stronger password with at least 8 characters.",
    over_request_rate_limit:
      "Too many attempts. Wait a little, then try again.",
    over_email_send_rate_limit:
      "The email limit has been reached. Try again later.",
    signup_disabled: "New registrations are currently unavailable.",
    otp_expired:
      "This confirmation link has expired. Request a new confirmation from sign-up.",
  };
  return (
    (code && messages[code]) ||
    "Authentication could not be completed. Check your connection and try again."
  );
}

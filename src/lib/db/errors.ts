import { ApiError } from "@/lib/api/errors";
import { EnvironmentError } from "@/lib/env";
import { ConnectionConfigError } from "@/lib/db/connection";

function unavailable(category: string): never {
  // Closed-field operator diagnostics: no URI, query, driver message or cause.
  if (process.env.VERCEL === "1")
    console.error(JSON.stringify({ event: "database_unavailable", category }));
  throw new ApiError("DATABASE_UNAVAILABLE");
}

export async function databaseOperation<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (
      error instanceof EnvironmentError ||
      error instanceof ConnectionConfigError
    )
      unavailable("configuration");
    let candidate: unknown = error;
    for (
      let depth = 0;
      depth < 4 && candidate && typeof candidate === "object";
      depth++
    ) {
      const { code, cause } = candidate as { code?: string; cause?: unknown };
      if (["23505", "23503", "23514"].includes(code ?? ""))
        throw new ApiError("CONFLICT");
      if (
        /^(08|53|57P)/.test(code ?? "") ||
        [
          "ETIMEDOUT",
          "ECONNREFUSED",
          "ENETUNREACH",
          "ENOTFOUND",
          "ECONNRESET",
          "28P01",
          "3D000",
          "SELF_SIGNED_CERT_IN_CHAIN",
          "DEPTH_ZERO_SELF_SIGNED_CERT",
          "CERT_HAS_EXPIRED",
          "ERR_TLS_CERT_ALTNAME_INVALID",
        ].includes(code ?? "")
      )
        unavailable(code ?? "connection");
      candidate = cause;
    }
    throw new ApiError("INTERNAL_ERROR");
  }
}

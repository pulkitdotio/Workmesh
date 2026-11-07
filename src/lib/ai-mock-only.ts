import "server-only";
import { ApiError } from "@/lib/api/errors";
// A caller can require a cheaper mode; it can never select/enable a provider.
// Demo scripts use this fail-closed guard against an accidentally real server.
export function assertMockOnly(
  request: Request,
  kind: "generation" | "embedding" | "both",
) {
  const value = request.headers.get("x-ai-require-mock");
  if (value === null) return;
  if (value !== "true") throw new ApiError("INVALID_REQUEST");
  if (kind !== "embedding" && (process.env.AI_PROVIDER ?? "mock") !== "mock")
    throw new ApiError("AI_NOT_CONFIGURED");
  if (
    kind !== "generation" &&
    (process.env.EMBEDDING_PROVIDER ?? "mock") !== "mock"
  )
    throw new ApiError("EMBEDDING_NOT_CONFIGURED");
}

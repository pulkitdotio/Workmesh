import { ApiError } from "@/lib/api/errors";
export const GENERATION_LIMITS = {
  timeoutMs: 20000,
  maxOutputTokens: 8192,
  leaseSeconds: 90,
  perUserHour: 3,
  perWorkspaceDay: 10,
  mockPerUserHour: 20,
  mockPerWorkspaceDay: 50,
} as const;
export interface AIProvider {
  readonly name: "mock" | "gemini";
  readonly model: string;
  generate(brief: string, signal: AbortSignal): Promise<string>;
}
export function mapProviderError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (
    error instanceof Error &&
    ["AbortError", "TimeoutError"].includes(error.name)
  )
    return new ApiError("AI_TIMEOUT");
  const status =
    error && typeof error === "object" && "status" in error
      ? Number(error.status)
      : 0;
  if (status === 429) return new ApiError("AI_QUOTA_EXCEEDED");
  if (status === 404) return new ApiError("AI_MODEL_UNAVAILABLE");
  if (status === 401 || status === 403)
    return new ApiError("AI_NOT_CONFIGURED");
  if (status === 400 || status === 422)
    return new ApiError("AI_NOT_CONFIGURED");
  if (status === 408 || status === 504) return new ApiError("AI_TIMEOUT");
  return new ApiError("AI_UNAVAILABLE");
}
export async function generateBounded(
  provider: AIProvider,
  brief: string,
  timeoutMs: number = GENERATION_LIMITS.timeoutMs,
) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      provider.generate(brief, controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new ApiError("AI_TIMEOUT"));
        }, timeoutMs);
      }),
    ]);
  } catch (error) {
    throw mapProviderError(error);
  } finally {
    clearTimeout(timer);
  }
}

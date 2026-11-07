import { ApiError } from "@/lib/api/errors";
export const EMBEDDING_LIMITS = {
  dimensions: 768,
  inputs: 32,
  inputBytes: 1800,
  timeoutMs: 45000,
  leaseSeconds: 90,
  liveHttpTimeoutMs: 75000,
  responseBytes: 524288,
  perUserHour: 10,
  perWorkspaceDay: 30,
  userUnitsHour: 64,
  workspaceUnitsDay: 256,
  mockPerUserHour: 100,
  mockPerWorkspaceDay: 500,
  mockUserUnitsHour: 3200,
  mockWorkspaceUnitsDay: 16000,
} as const;
export type EmbeddingTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";
export interface EmbeddingProvider {
  readonly name: "mock" | "gemini";
  readonly model: string;
  readonly space: string;
  embed(
    texts: readonly string[],
    task: EmbeddingTask,
    signal: AbortSignal,
  ): Promise<number[][]>;
}
export const embeddingSpace = (provider: string, model: string) =>
  `${provider}:${model}:768:retrieval-v1:l2-v1`;
export function normalizeVector(value: unknown): number[] {
  if (
    !Array.isArray(value) ||
    value.length !== 768 ||
    value.some((x) => typeof x !== "number" || !Number.isFinite(x))
  )
    throw new ApiError("EMBEDDING_INVALID_RESPONSE");
  const maximum = Math.max(...value.map(Math.abs));
  if (!maximum) throw new ApiError("EMBEDDING_INVALID_RESPONSE");
  const scaled = value.map((x) => x / maximum),
    norm = Math.hypot(...scaled);
  return scaled.map((x) => x / norm);
}
export function mapEmbeddingError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (
    error instanceof Error &&
    ["AbortError", "TimeoutError"].includes(error.name)
  )
    return new ApiError("EMBEDDING_TIMEOUT");
  const status =
    error && typeof error === "object" && "status" in error
      ? Number(error.status)
      : 0;
  if (status === 400 || status === 422)
    return new ApiError("EMBEDDING_REQUEST_REJECTED");
  if ([401, 403, 404].includes(status))
    return new ApiError("EMBEDDING_NOT_CONFIGURED");
  if (status === 429) return new ApiError("EMBEDDING_QUOTA_EXCEEDED");
  if ([408, 504].includes(status)) return new ApiError("EMBEDDING_TIMEOUT");
  return new ApiError("EMBEDDING_UNAVAILABLE");
}
export async function embedBounded(
  provider: EmbeddingProvider,
  texts: readonly string[],
  task: EmbeddingTask,
  timeoutMs: number = EMBEDDING_LIMITS.timeoutMs,
) {
  if (
    texts.length < 1 ||
    texts.length > 32 ||
    texts.some(
      (text) =>
        !text.trim() || text.length > 900 || Buffer.byteLength(text) > 1800,
    )
  )
    throw new ApiError("INVALID_REQUEST");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      provider.embed(texts, task, controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new ApiError("EMBEDDING_TIMEOUT"));
        }, timeoutMs);
      }),
    ]);
    if (!Array.isArray(result) || result.length !== texts.length)
      throw new ApiError("EMBEDDING_INVALID_RESPONSE");
    return result.map(normalizeVector);
  } catch (error) {
    throw mapEmbeddingError(error);
  } finally {
    clearTimeout(timer);
  }
}

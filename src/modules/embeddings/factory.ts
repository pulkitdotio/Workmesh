import "server-only";
import { getEmbeddingConfig } from "@/lib/env";
import { ApiError } from "@/lib/api/errors";
import { MockEmbeddingProvider } from "./mock";
import { GeminiEmbeddingProvider } from "./gemini";
import { developmentDiagnosticReporter } from "@/modules/ai/diagnostics";
export function createEmbeddingProvider(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  try {
    const config = getEmbeddingConfig(env);
    if (config.provider === "mock") return new MockEmbeddingProvider();
    if (env.GEMINI_FREE_TIER_CONFIRMED !== "true")
      throw new ApiError("EMBEDDING_NOT_CONFIGURED");
    return new GeminiEmbeddingProvider(
      config.apiKey,
      config.model,
      developmentDiagnosticReporter(env),
    );
  } catch {
    throw new ApiError("EMBEDDING_NOT_CONFIGURED");
  }
}

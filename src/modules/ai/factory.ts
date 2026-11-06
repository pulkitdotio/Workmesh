import "server-only";
import { getAiConfig } from "@/lib/env";
import { ApiError } from "@/lib/api/errors";
import { MockProvider } from "./mock";
import { GeminiProvider } from "./gemini";
import type { AIProvider } from "./provider";
import { developmentDiagnosticReporter } from "./diagnostics";
export function createAIProvider(
  env: Readonly<Record<string, string | undefined>> = process.env,
): AIProvider {
  try {
    const config = getAiConfig(env);
    if (config.provider === "mock") return new MockProvider();
    if (env.GEMINI_FREE_TIER_CONFIRMED !== "true")
      throw new ApiError("AI_NOT_CONFIGURED");
    return new GeminiProvider(
      config.apiKey,
      config.model,
      undefined,
      developmentDiagnosticReporter(env),
    );
  } catch {
    throw new ApiError("AI_NOT_CONFIGURED");
  }
}

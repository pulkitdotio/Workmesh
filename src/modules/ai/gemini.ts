import "server-only";
import type { GoogleGenAI } from "@google/genai";
import { ApiError } from "@/lib/api/errors";
import { planJsonSchema, PLAN_LIMITS } from "./schemas";
import { PLAN_SYSTEM_PROMPT, planUserPrompt } from "./prompt";
import {
  GENERATION_LIMITS,
  mapProviderError,
  type AIProvider,
} from "./provider";

// Bound the entire SDK response before its JSON parser, including provider error bodies.
export async function boundedGeminiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const url = new URL(
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url,
  );
  if (
    url.protocol !== "https:" ||
    url.hostname !== "generativelanguage.googleapis.com"
  )
    throw new ApiError("AI_UNAVAILABLE");
  const signal = AbortSignal.any([
    ...(init?.signal ? [init.signal] : []),
    AbortSignal.timeout(GENERATION_LIMITS.timeoutMs),
  ]);
  const response = await fetch(input, { ...init, signal, redirect: "error" });
  if (
    Number(response.headers.get("content-length") ?? 0) >
    PLAN_LIMITS.responseBytes
  ) {
    await response.body?.cancel();
    throw new ApiError("AI_INVALID_RESPONSE");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new ApiError("AI_INVALID_RESPONSE");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > PLAN_LIMITS.responseBytes)
        throw new ApiError("AI_INVALID_RESPONSE");
      chunks.push(result.value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  }
  return new Response(Buffer.concat(chunks), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
type GenerationClient = Pick<GoogleGenAI["models"], "generateContent">;
export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  constructor(
    private readonly key: string,
    readonly model: string,
    private readonly clientFactory?: () => Promise<GenerationClient>,
  ) {}
  async generate(brief: string, signal: AbortSignal): Promise<string> {
    try {
      const client = this.clientFactory
        ? await this.clientFactory()
        : new (await import("@google/genai")).GoogleGenAI({
            apiKey: this.key,
            vertexai: false,
            httpOptions: {
              timeout: GENERATION_LIMITS.timeoutMs,
              retryOptions: { attempts: 1 },
              fetch: boundedGeminiFetch,
            },
          }).models;
      const result = await client.generateContent({
        model: this.model,
        contents: planUserPrompt(brief),
        config: {
          systemInstruction: PLAN_SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseJsonSchema: planJsonSchema,
          maxOutputTokens: GENERATION_LIMITS.maxOutputTokens,
          candidateCount: 1,
          abortSignal: signal,
        },
      });
      if (
        result.candidates?.length !== 1 ||
        result.candidates[0]?.finishReason !== "STOP"
      )
        throw new ApiError("AI_INVALID_RESPONSE");
      // Read text parts directly: no function/tool calls are accepted or executed.
      const parts = result.candidates[0]?.content?.parts ?? [];
      if (
        !parts.length ||
        parts.some(
          (part) =>
            !part.text ||
            part.thought ||
            part.functionCall ||
            part.executableCode,
        )
      )
        throw new ApiError("AI_INVALID_RESPONSE");
      const text = parts.map((part) => part.text).join("");
      if (
        !text.trim() ||
        Buffer.byteLength(text, "utf8") > PLAN_LIMITS.responseBytes
      )
        throw new ApiError("AI_INVALID_RESPONSE");
      return text;
    } catch (error) {
      throw mapProviderError(error);
    }
  }
}

import "server-only";
import type { GoogleGenAI } from "@google/genai";
import { ApiError } from "@/lib/api/errors";
import { parsePlanResponse, PLAN_LIMITS } from "./schemas";
import { geminiPlanOutputSchema } from "./gemini-schema";
import { PLAN_SYSTEM_PROMPT, planUserPrompt } from "./prompt";
import {
  GENERATION_LIMITS,
  mapProviderError,
  type AIProvider,
} from "./provider";
import {
  developmentDiagnosticReporter,
  httpDiagnosticLabel,
  recognizedCategory,
  recognizedErrorFields,
  transportFailureLabel,
  type ApiCategory,
  type DiagnosticLabel,
  type DiagnosticReporter,
  type ProviderFieldPath,
} from "./diagnostics";

type TransportObservation = {
  upstreamHttpStatus: number | null;
  apiCategory: ApiCategory | null;
  label: DiagnosticLabel | null;
  fieldPaths: ProviderFieldPath[];
};

// Bound the entire SDK response before its JSON parser, including provider error bodies.
export async function boundedGeminiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  observe: (value: Partial<TransportObservation>) => void = () => {},
): Promise<Response> {
  let url: URL;
  try {
    url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
  } catch {
    observe({ label: "transport_configuration" });
    throw new ApiError("AI_UNAVAILABLE");
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "generativelanguage.googleapis.com" ||
    url.username ||
    url.password ||
    url.port
  ) {
    observe({ label: "transport_configuration" });
    throw new ApiError("AI_UNAVAILABLE");
  }
  const signal = AbortSignal.any([
    ...(init?.signal ? [init.signal] : []),
    AbortSignal.timeout(GENERATION_LIMITS.timeoutMs),
  ]);
  let response: Response;
  try {
    response = await fetch(input, { ...init, signal, redirect: "error" });
  } catch (error) {
    const label = transportFailureLabel(error, signal);
    observe({ label });
    throw new ApiError(label === "timeout" ? "AI_TIMEOUT" : "AI_UNAVAILABLE");
  }
  observe({ upstreamHttpStatus: response.status });
  if (
    Number(response.headers.get("content-length") ?? 0) >
    PLAN_LIMITS.responseBytes
  ) {
    observe({ label: "response_limit" });
    await response.body?.cancel().catch(() => {});
    throw new ApiError("AI_INVALID_RESPONSE");
  }
  const reader = response.body?.getReader();
  if (!reader) {
    observe({ label: "response_format" });
    throw new ApiError("AI_INVALID_RESPONSE");
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > PLAN_LIMITS.responseBytes) {
        observe({ label: "response_limit" });
        throw new ApiError("AI_INVALID_RESPONSE");
      }
      chunks.push(result.value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (!(error instanceof ApiError))
      observe({ label: transportFailureLabel(error, signal) });
    throw error;
  } finally {
    reader.releaseLock();
  }
  const body = Buffer.concat(chunks);
  try {
    const parsed: unknown = JSON.parse(body.toString("utf8"));
    if (
      !response.ok &&
      parsed &&
      typeof parsed === "object" &&
      "error" in parsed
    ) {
      const error = parsed.error;
      if (error && typeof error === "object" && "status" in error)
        observe({ apiCategory: recognizedCategory(error.status) });
      observe({ fieldPaths: recognizedErrorFields(error) });
    }
  } catch {
    // Preserve observed non-2xx status even when its error body is malformed.
    if (response.ok) {
      observe({ label: "response_json" });
      throw new ApiError("AI_INVALID_RESPONSE");
    }
  }
  return new Response(body, {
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
    private readonly report:
      DiagnosticReporter | undefined = developmentDiagnosticReporter(),
  ) {}
  async generate(brief: string, signal: AbortSignal): Promise<string> {
    const started = performance.now();
    const observation: TransportObservation = {
      upstreamHttpStatus: null,
      apiCategory: null,
      label: null,
      fieldPaths: [],
    };
    const observe = (value: Partial<TransportObservation>) =>
      Object.assign(observation, value);
    const report = (label: DiagnosticLabel) => {
      try {
        this.report?.({
          label,
          upstreamHttpStatus: observation.upstreamHttpStatus,
          apiCategory: observation.apiCategory,
          elapsedMs: Math.round(performance.now() - started),
          fieldPaths: observation.fieldPaths,
        });
      } catch {
        /* Diagnostics must never change generation behavior. */
      }
    };
    try {
      const client = this.clientFactory
        ? await this.clientFactory()
        : new (await import("@google/genai")).GoogleGenAI({
            apiKey: this.key,
            vertexai: false,
            httpOptions: {
              timeout: GENERATION_LIMITS.timeoutMs,
              retryOptions: { attempts: 1 },
              fetch: (input, init) => boundedGeminiFetch(input, init, observe),
            },
          }).models;
      const result = await client.generateContent({
        model: this.model,
        contents: planUserPrompt(brief),
        config: {
          systemInstruction: PLAN_SYSTEM_PROMPT,
          responseMimeType: "application/json",
          responseJsonSchema: geminiPlanOutputSchema,
          maxOutputTokens: GENERATION_LIMITS.maxOutputTokens,
          abortSignal: signal,
        },
      });
      if (
        result.candidates?.length !== 1 ||
        result.candidates[0]?.finishReason !== "STOP"
      ) {
        observe({ label: "response_format" });
        throw new ApiError("AI_INVALID_RESPONSE");
      }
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
      ) {
        observe({ label: "response_format" });
        throw new ApiError("AI_INVALID_RESPONSE");
      }
      const text = parts.map((part) => part.text).join("");
      if (
        !text.trim() ||
        Buffer.byteLength(text, "utf8") > PLAN_LIMITS.responseBytes
      ) {
        observe({ label: "response_limit" });
        throw new ApiError("AI_INVALID_RESPONSE");
      }
      // Validate here for diagnostic precision; the service still revalidates before persistence.
      try {
        JSON.parse(text);
      } catch {
        observe({ label: "response_json" });
        throw new ApiError("AI_INVALID_RESPONSE");
      }
      try {
        parsePlanResponse(text);
      } catch {
        observe({ label: "plan_schema" });
        throw new ApiError("AI_INVALID_RESPONSE");
      }
      report("success");
      return text;
    } catch (error) {
      // Only a Response observed by our HTTPS transport establishes upstream HTTP status.
      const status = observation.upstreamHttpStatus;
      if (status !== null && (status < 200 || status >= 300)) {
        report(httpDiagnosticLabel(status));
        throw mapProviderError({ status });
      }
      const safe =
        signal.aborted || observation.label === "timeout"
          ? new ApiError("AI_TIMEOUT")
          : mapProviderError(error);
      report(
        observation.label ??
          (safe.code === "AI_TIMEOUT" || signal.aborted
            ? "timeout"
            : "sdk_error"),
      );
      throw safe;
    }
  }
}

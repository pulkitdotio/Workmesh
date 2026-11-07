import "server-only";
import { ApiError } from "@/lib/api/errors";
import {
  developmentDiagnosticReporter,
  httpDiagnosticLabel,
  recognizedCategory,
  recognizedErrorFields,
  transportFailureLabel,
  type ProviderDiagnostic,
} from "@/modules/ai/diagnostics";
import {
  EMBEDDING_LIMITS,
  embeddingSpace,
  mapEmbeddingError,
  normalizeVector,
  type EmbeddingTask,
  type EmbeddingProvider,
} from "./provider";
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini";
  readonly space: string;
  constructor(
    private readonly key: string,
    readonly model: string,
    private readonly report = developmentDiagnosticReporter(),
  ) {
    this.space = embeddingSpace(this.name, model);
  }
  async embed(
    texts: readonly string[],
    task: EmbeddingTask,
    signal: AbortSignal,
  ) {
    const started = performance.now();
    const diagnostic: ProviderDiagnostic = {
      label: "sdk_error",
      upstreamHttpStatus: null,
      apiCategory: null,
      fieldPaths: [],
      elapsedMs: 0,
    };
    const transport = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
      );
      if (
        url.protocol !== "https:" ||
        url.hostname !== "generativelanguage.googleapis.com" ||
        url.username ||
        url.password ||
        url.port
      ) {
        diagnostic.label = "transport_configuration";
        throw new ApiError("EMBEDDING_UNAVAILABLE");
      }
      const boundedSignal = AbortSignal.any([
        signal,
        ...(init?.signal ? [init.signal] : []),
        AbortSignal.timeout(EMBEDDING_LIMITS.timeoutMs),
      ]);
      let response: Response;
      try {
        response = await fetch(input, {
          ...init,
          signal: boundedSignal,
          redirect: "error",
        });
      } catch (error) {
        diagnostic.label = transportFailureLabel(error, boundedSignal);
        throw new ApiError(
          diagnostic.label === "timeout"
            ? "EMBEDDING_TIMEOUT"
            : "EMBEDDING_UNAVAILABLE",
        );
      }
      diagnostic.upstreamHttpStatus = response.status;
      const reader = response.body?.getReader();
      if (!reader) {
        diagnostic.label = "response_format";
        throw new ApiError("EMBEDDING_INVALID_RESPONSE");
      }
      let bytes = 0;
      const chunks: Uint8Array[] = [];
      try {
        if (
          Number(response.headers.get("content-length") ?? 0) >
          EMBEDDING_LIMITS.responseBytes
        ) {
          diagnostic.label = "response_limit";
          throw new ApiError("EMBEDDING_INVALID_RESPONSE");
        }
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          bytes += part.value.byteLength;
          if (bytes > EMBEDDING_LIMITS.responseBytes) {
            diagnostic.label = "response_limit";
            throw new ApiError("EMBEDDING_INVALID_RESPONSE");
          }
          chunks.push(part.value);
        }
      } catch (error) {
        await reader.cancel().catch(() => {});
        if (!(error instanceof ApiError)) {
          diagnostic.label = transportFailureLabel(error, boundedSignal);
          throw new ApiError(
            diagnostic.label === "timeout"
              ? "EMBEDDING_TIMEOUT"
              : "EMBEDDING_UNAVAILABLE",
          );
        }
        throw error;
      } finally {
        reader.releaseLock();
      }
      const body = Buffer.concat(chunks);
      let parsed: unknown;
      try {
        parsed = JSON.parse(body.toString("utf8"));
      } catch {
        if (response.ok) {
          diagnostic.label = "response_json";
          throw new ApiError("EMBEDDING_INVALID_RESPONSE");
        }
      }
      if (
        !response.ok &&
        parsed &&
        typeof parsed === "object" &&
        "error" in parsed
      ) {
        const error = parsed.error;
        if (error && typeof error === "object" && "status" in error)
          diagnostic.apiCategory = recognizedCategory(error.status);
        diagnostic.fieldPaths = recognizedErrorFields(error);
      }
      return new Response(body, {
        status: response.status,
        headers: response.headers,
      });
    };
    try {
      const client = new (await import("@google/genai")).GoogleGenAI({
        apiKey: this.key,
        vertexai: false,
        httpOptions: {
          timeout: EMBEDDING_LIMITS.timeoutMs,
          retryOptions: { attempts: 1 },
          fetch: transport,
        },
      });
      const result = await client.models.embedContent({
        model: this.model,
        contents: [...texts],
        config: {
          taskType: task,
          outputDimensionality: 768,
          abortSignal: signal,
        },
      });
      if (result.embeddings?.length !== texts.length)
        throw new ApiError("EMBEDDING_INVALID_RESPONSE");
      const vectors = result.embeddings.map((item) =>
        normalizeVector(item.values),
      );
      diagnostic.label = "success";
      return vectors;
    } catch (error) {
      const status = diagnostic.upstreamHttpStatus;
      if (status !== null && (status < 200 || status >= 300)) {
        diagnostic.label = httpDiagnosticLabel(status);
        throw mapEmbeddingError({ status });
      }
      const safe = signal.aborted
        ? new ApiError("EMBEDDING_TIMEOUT")
        : mapEmbeddingError(error);
      if (
        safe.code === "EMBEDDING_INVALID_RESPONSE" &&
        diagnostic.label === "sdk_error"
      )
        diagnostic.label = "embedding_vector";
      if (safe.code === "EMBEDDING_TIMEOUT") diagnostic.label = "timeout";
      throw safe;
    } finally {
      diagnostic.elapsedMs = Math.round(performance.now() - started);
      try {
        this.report?.(diagnostic);
      } catch {}
    }
  }
}

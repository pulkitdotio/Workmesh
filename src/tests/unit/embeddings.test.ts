import { describe, it, expect, vi, afterEach } from "vitest";
import { GeminiEmbeddingProvider } from "@/modules/embeddings/gemini";
import { createEmbeddingProvider } from "@/modules/embeddings/factory";
import { embedBounded, EMBEDDING_LIMITS } from "@/modules/embeddings/provider";
import { getEmbeddingConfig } from "@/lib/env";
import { describeError } from "@/lib/api/errors";
afterEach(() => vi.unstubAllGlobals());
const vector = () => Array.from({ length: 768 }, (_, i) => i + 1);
describe("real embedding SDK protocol over offline HTTP", () => {
  it.each(["network", "abort", "bodyTimeout", "oversize"])(
    "bounds and redacts %s transport failures",
    async (mode) => {
      const fetch = vi.fn();
      if (mode === "network")
        fetch.mockRejectedValue(
          new TypeError("private endpoint", { cause: { code: "ENOTFOUND" } }),
        );
      else if (mode === "abort")
        fetch.mockRejectedValue(
          new DOMException("private details", "AbortError"),
        );
      else if (mode === "bodyTimeout")
        fetch.mockResolvedValue(
          new Response(
            new ReadableStream({
              start(controller) {
                controller.error(
                  new DOMException("private details", "TimeoutError"),
                );
              },
            }),
          ),
        );
      else fetch.mockResolvedValue(new Response("x".repeat(524289)));
      vi.stubGlobal("fetch", fetch);
      const report = vi.fn(),
        provider = new GeminiEmbeddingProvider(
          "synthetic-secret",
          "gemini-embedding-001",
          report,
        );
      await expect(
        embedBounded(provider, ["query"], "RETRIEVAL_QUERY"),
      ).rejects.toMatchObject({
        code:
          mode === "oversize"
            ? "EMBEDDING_INVALID_RESPONSE"
            : mode === "network"
              ? "EMBEDDING_UNAVAILABLE"
              : "EMBEDDING_TIMEOUT",
      });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(report.mock.calls)).not.toContain("private");
    },
  );
  it("has lazy independent provider configuration with fixed model/dimensions", () => {
    expect(getEmbeddingConfig({ AI_PROVIDER: "gemini" })).toEqual({
      provider: "mock",
    });
    expect(
      getEmbeddingConfig({
        EMBEDDING_PROVIDER: "gemini",
        GEMINI_API_KEY: "synthetic",
      }),
    ).toMatchObject({
      provider: "gemini",
      model: "gemini-embedding-001",
      dimensions: 768,
    });
    for (const settings of [
      {},
      {
        GEMINI_API_KEY: "synthetic",
        GEMINI_FREE_TIER_CONFIRMED: "true",
        GEMINI_EMBEDDING_DIMENSIONS: "1536",
      },
      {
        GEMINI_API_KEY: "synthetic",
        GEMINI_EMBEDDING_MODEL: "other",
        GEMINI_FREE_TIER_CONFIRMED: "true",
      },
    ])
      expect(() =>
        createEmbeddingProvider({ EMBEDDING_PROVIDER: "gemini", ...settings }),
      ).toThrowError(
        expect.objectContaining({ code: "EMBEDDING_NOT_CONFIGURED" }),
      );
    expect(
      createEmbeddingProvider({
        AI_PROVIDER: "mock",
        EMBEDDING_PROVIDER: "gemini",
        GEMINI_API_KEY: "synthetic",
        GEMINI_FREE_TIER_CONFIRMED: "true",
      }),
    ).toBeInstanceOf(GeminiEmbeddingProvider);
  });
  it.each(["RETRIEVAL_DOCUMENT", "RETRIEVAL_QUERY"] as const)(
    "sends correct %s model/dimension configuration with one bounded call",
    async (task) => {
      const texts =
        task === "RETRIEVAL_DOCUMENT"
          ? ["First document", "Second document"]
          : ["Query text"];
      const fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            embeddings: texts.map(() => ({ values: vector() })),
          }),
        ),
      );
      vi.stubGlobal("fetch", fetch);
      const result = await embedBounded(
        new GeminiEmbeddingProvider(
          "synthetic-secret-key",
          "gemini-embedding-001",
        ),
        texts,
        task,
      );
      expect(result).toHaveLength(texts.length);
      for (const values of result) {
        expect(values).toHaveLength(768);
        expect(Math.hypot(...values)).toBeCloseTo(1, 10);
      }
      expect(fetch).toHaveBeenCalledTimes(1);
      const [input, init] = fetch.mock.calls[0]!;
      expect(String(input)).toContain(
        "/models/gemini-embedding-001:batchEmbedContents",
      );
      expect(new Headers(init.headers).get("x-server-timeout")).toBe("45");
      expect(init.redirect).toBe("error");
      const body = JSON.parse(String(init.body));
      expect(body.requests).toHaveLength(texts.length);
      for (const [i, request] of body.requests.entries()) {
        expect(request).toMatchObject({
          model: "models/gemini-embedding-001",
          taskType: task,
          outputDimensionality: 768,
          content: { parts: [{ text: texts[i] }] },
        });
        expect(request.tools).toBeUndefined();
      }
      expect(JSON.stringify(body)).not.toContain("synthetic-secret-key");
      expect(EMBEDDING_LIMITS.responseBytes).toBe(524288);
    },
  );
  it.each([
    [400, "EMBEDDING_REQUEST_REJECTED"],
    [401, "EMBEDDING_NOT_CONFIGURED"],
    [403, "EMBEDDING_NOT_CONFIGURED"],
    [429, "EMBEDDING_QUOTA_EXCEEDED"],
    [503, "EMBEDDING_UNAVAILABLE"],
    [504, "EMBEDDING_TIMEOUT"],
  ])(
    "safely classifies observed upstream %i without retry",
    async (status, code) => {
      const fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              status: "INVALID_ARGUMENT",
              message: "private error body",
            },
          }),
          { status },
        ),
      );
      vi.stubGlobal("fetch", fetch);
      const error = await embedBounded(
        new GeminiEmbeddingProvider("synthetic", "gemini-embedding-001"),
        ["Query"],
        "RETRIEVAL_QUERY",
      ).catch((e: unknown) => e);
      expect(error).toMatchObject({ code });
      expect(JSON.stringify(describeError(error))).not.toContain("private");
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );
  it.each([
    { embeddings: [] },
    { embeddings: [{ values: Array(767).fill(1) }] },
    { embeddings: [{ values: Array(768).fill(0) }] },
  ])("rejects invalid SDK vectors %#", async (body) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(body))),
    );
    await expect(
      embedBounded(
        new GeminiEmbeddingProvider("synthetic", "gemini-embedding-001"),
        ["query"],
        "RETRIEVAL_QUERY",
      ),
    ).rejects.toMatchObject({ code: "EMBEDDING_INVALID_RESPONSE" });
  });
});

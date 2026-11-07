import { describe, it, expect, vi, afterEach } from "vitest";
import {
  chunkDocument,
  contentHash,
  CHUNKER_VERSION,
  DOCUMENT_LIMITS,
} from "@/modules/documents/chunking";
import {
  createDocumentSchema,
  updateDocumentSchema,
  searchSchema,
} from "@/modules/documents/schemas";
import { MockEmbeddingProvider } from "@/modules/embeddings/mock";
import { createEmbeddingProvider } from "@/modules/embeddings/factory";
import { normalizeVector, embedBounded } from "@/modules/embeddings/provider";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("deterministic bounded documents and embeddings", () => {
  it.each([
    "A short plain text document.",
    "# Markdown\n\nFirst paragraph.\n\n## Heading\nSecond paragraph.",
    "long paragraph ".repeat(1000),
    "日本語 😀 हिन्दी café ".repeat(500),
    "x".repeat(20000),
  ])(
    "chunks ordered Unicode/plain/Markdown content reproducibly %#",
    (body) => {
      const a = chunkDocument(body),
        b = chunkDocument(body);
      expect(a).toEqual(b);
      expect(a.length).toBeGreaterThan(0);
      expect(a.length).toBeLessThanOrEqual(32);
      for (const [i, chunk] of a.entries()) {
        expect(chunk.chunkIndex).toBe(i);
        expect(chunk.chunkText.trim()).not.toBe("");
        expect(chunk.chunkText.isWellFormed()).toBe(true);
        expect(chunk.chunkText.length).toBeLessThanOrEqual(900);
        expect(Buffer.byteLength(chunk.chunkText)).toBeLessThanOrEqual(1800);
        expect(chunk.contentHash).toBe(contentHash(chunk.chunkText));
      }
      expect(CHUNKER_VERSION).toBe("paragraph-v1");
      expect(contentHash(body)).toBe(contentHash(body));
      expect(contentHash(body + "changed")).not.toBe(contentHash(body));
    },
  );
  it("prefers a nearby paragraph boundary and retains overlap", () => {
    const body = "a".repeat(800) + "\n\n" + "b".repeat(500);
    const chunks = chunkDocument(body);
    expect(chunks[0]!.chunkText).toBe("a".repeat(800));
    expect(chunks[1]!.chunkText.startsWith("a")).toBe(true);
    expect(chunks.map((c) => c.chunkText).join("")).toContain("b".repeat(500));
  });
  it.each([
    "",
    "   \r\n",
    "binary\0body",
    "bad\u0001body",
    "bad\ud800",
    "x".repeat(20001),
    "日".repeat(15000),
  ])("rejects empty/binary/oversize content %#", (body) => {
    expect(() => chunkDocument(body)).toThrow();
    expect(
      createDocumentSchema.safeParse({ title: "Test", body }).success,
    ).toBe(false);
  });
  it("validates strict payloads, conservative byte caps and omitted fields", () => {
    expect(
      createDocumentSchema.parse({ title: "  Launch ", body: "Original text" }),
    ).toEqual({ title: "Launch", body: "Original text", projectId: null });
    for (const value of [
      { title: "", body: "Valid" },
      { title: "x".repeat(181), body: "Valid" },
      { title: "Valid", body: "body", createdBy: "forged" },
    ])
      expect(createDocumentSchema.safeParse(value).success).toBe(false);
    expect(updateDocumentSchema.parse({ title: "Updated" })).toEqual({
      title: "Updated",
    });
    expect(updateDocumentSchema.safeParse({}).success).toBe(false);
    expect(searchSchema.parse({ query: " launch " })).toEqual({
      query: "launch",
      limit: 5,
    });
    for (const value of [
      { query: "" },
      { query: "x".repeat(501) },
      { query: "a", limit: 21 },
      { query: "a", workspaceId: "forged" },
    ])
      expect(searchSchema.safeParse(value).success).toBe(false);
    expect(DOCUMENT_LIMITS.bodyBytes).toBe(40000);
  });
  it("normalizes finite nonzero 768-dimensional vectors without overflow", () => {
    for (const scale of [1e-300, 1, 1e300]) {
      const values = normalizeVector(Array(768).fill(scale));
      expect(Math.hypot(...values)).toBeCloseTo(1, 12);
      expect(values.every(Number.isFinite)).toBe(true);
    }
  });
  it.each([
    [],
    Array(767).fill(1),
    Array(769).fill(1),
    Array(768).fill(0),
    Array(768).fill(NaN),
    Array(768).fill(Infinity),
    Array(768).fill("1"),
    null,
  ])("rejects malformed vectors %#", (value) =>
    expect(() => normalizeVector(value)).toThrowError(
      expect.objectContaining({ code: "EMBEDDING_INVALID_RESPONSE" }),
    ),
  );
  it("provides deterministic offline retrieval fixtures with no key/network", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const provider = createEmbeddingProvider({});
    expect(provider).toBeInstanceOf(MockEmbeddingProvider);
    const text = "onboarding authentication integration QA",
      a = await embedBounded(provider, [text], "RETRIEVAL_DOCUMENT"),
      b = await embedBounded(provider, [text], "RETRIEVAL_QUERY");
    expect(a).toEqual(b);
    expect(a[0]).toHaveLength(768);
    expect(Math.hypot(...a[0]!)).toBeCloseTo(1);
    expect(provider.name).toBe("mock");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("bounds an unresponsive provider and aborts it", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const checked = expect(
      embedBounded(
        {
          name: "mock",
          model: "fixture",
          space: "fixture",
          embed: async (_text, _task, s) => {
            signal = s;
            return new Promise(() => {});
          },
        },
        ["text"],
        "RETRIEVAL_QUERY",
        20,
      ),
    ).rejects.toMatchObject({ code: "EMBEDDING_TIMEOUT" });
    await vi.advanceTimersByTimeAsync(20);
    await checked;
    expect(signal?.aborted).toBe(true);
  });
});

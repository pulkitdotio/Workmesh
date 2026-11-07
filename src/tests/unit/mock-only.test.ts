import { afterEach, describe, expect, it, vi } from "vitest";
import { assertMockOnly } from "@/lib/ai-mock-only";
afterEach(() => vi.unstubAllEnvs());
describe("caller mock-only guard cannot enable or switch providers", () => {
  it("permits explicitly mocked servers", () => {
    vi.stubEnv("AI_PROVIDER", "mock");
    vi.stubEnv("EMBEDDING_PROVIDER", "mock");
    expect(() =>
      assertMockOnly(
        new Request("http://localhost", {
          headers: { "x-ai-require-mock": "true" },
        }),
        "both",
      ),
    ).not.toThrow();
  });
  it.each(["generation", "embedding", "both"] as const)(
    "rejects real %s mode for demo requests",
    (kind) => {
      vi.stubEnv("AI_PROVIDER", "gemini");
      vi.stubEnv("EMBEDDING_PROVIDER", "gemini");
      expect(() =>
        assertMockOnly(
          new Request("http://localhost", {
            headers: { "x-ai-require-mock": "true" },
          }),
          kind,
        ),
      ).toThrow();
      expect(process.env.AI_PROVIDER).toBe("gemini");
    },
  );
  it("does not change ordinary endpoint behavior without the header", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    expect(() =>
      assertMockOnly(new Request("http://localhost"), "generation"),
    ).not.toThrow();
  });
  it("rejects unsupported header values", () =>
    expect(() =>
      assertMockOnly(
        new Request("http://localhost", {
          headers: { "x-ai-require-mock": "gemini" },
        }),
        "both",
      ),
    ).toThrow());
});

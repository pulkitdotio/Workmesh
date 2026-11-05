import { describe, expect, it } from "vitest";
import {
  EnvironmentError,
  getAiConfig,
  getDatabaseConfig,
  getSupabaseConfig,
} from "@/lib/env";

describe("lazy service configuration", () => {
  it("defaults to mock selection without any credentials", () => {
    expect(getAiConfig({})).toEqual({ provider: "mock" });
  });

  it("ignores unused live-provider configuration in mock selection", () => {
    expect(
      getAiConfig({
        AI_PROVIDER: "mock",
        GEMINI_EMBEDDING_DIMENSIONS: "invalid",
      }),
    ).toEqual({ provider: "mock" });
  });

  it("rejects missing service configuration only when requested", () => {
    expect(() => getDatabaseConfig({})).toThrow(EnvironmentError);
    expect(() => getSupabaseConfig({})).toThrow(EnvironmentError);
    expect(() => getAiConfig({ AI_PROVIDER: "gemini" })).toThrow(
      EnvironmentError,
    );
  });

  it("accepts service config independently, without opening a connection", () => {
    expect(
      getDatabaseConfig({
        DATABASE_URL: "postgresql://user:placeholder@localhost:5432/test",
      }).url,
    ).toContain("localhost");
    expect(
      getSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "placeholder",
      }),
    ).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "placeholder",
    });
  });

  it("rejects non-Postgres database and non-HTTP Supabase URLs", () => {
    expect(() =>
      getDatabaseConfig({ DATABASE_URL: "https://example.com" }),
    ).toThrow(EnvironmentError);
    expect(() =>
      getSupabaseConfig({
        NEXT_PUBLIC_SUPABASE_URL: "file:///private",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "placeholder",
      }),
    ).toThrow(EnvironmentError);
  });

  const gemini = {
    AI_PROVIDER: "gemini",
    GEMINI_API_KEY: "test-placeholder",
    GEMINI_MODEL: "test-configured-model",
  };

  it("requires an explicit generation model and fixes embedding dimensions", () => {
    expect(getAiConfig(gemini)).toMatchObject({
      provider: "gemini",
      model: "test-configured-model",
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 768,
    });
    expect(() => getAiConfig({ ...gemini, GEMINI_MODEL: undefined })).toThrow(
      EnvironmentError,
    );
    expect(() =>
      getAiConfig({
        ...gemini,
        GEMINI_MODEL: "choose_verified_free_tier_generation_model",
      }),
    ).toThrow(EnvironmentError);
    expect(() =>
      getAiConfig({ ...gemini, GEMINI_EMBEDDING_DIMENSIONS: "1536" }),
    ).toThrow(EnvironmentError);
  });

  it("rejects unknown providers", () => {
    expect(() => getAiConfig({ AI_PROVIDER: "other" })).toThrow(
      EnvironmentError,
    );
  });

  it("never includes invalid private values or Zod issues in config errors", () => {
    try {
      getDatabaseConfig({ DATABASE_URL: "private-invalid-connection-string" });
      expect.fail("Expected validation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(EnvironmentError);
      expect(String(error)).not.toContain("private-invalid");
      expect(error).not.toHaveProperty("issues");
    }
  });
});

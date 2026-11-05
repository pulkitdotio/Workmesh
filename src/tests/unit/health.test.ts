import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, runtime } from "../../../app/api/health/route";

afterEach(() => vi.unstubAllEnvs());

describe("GET /api/health", () => {
  it("returns liveness without credentials or external service requests", async () => {
    for (const key of [
      "DATABASE_URL",
      "GEMINI_API_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ]) {
      vi.stubEnv(key, undefined);
    }
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network forbidden"));
    const response = await GET();
    expect(runtime).toBe("nodejs");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toMatch(/^[\da-f-]{36}$/);
    expect(await response.json()).toEqual({ data: { status: "ok" } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("creates a fresh request ID for each call", async () => {
    const first = await GET();
    const second = await GET();
    expect(first.headers.get("x-request-id")).not.toBe(
      second.headers.get("x-request-id"),
    );
  });
});

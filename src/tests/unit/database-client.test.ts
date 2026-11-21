import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const doubles = vi.hoisted(() => ({
  pool: vi.fn(function () {
    return { on: vi.fn() };
  }),
  attach: vi.fn(),
  drizzle: vi.fn((pool: unknown) => ({ pool })),
  config: vi.fn(() => ({ url: "synthetic-connection" })),
  options: vi.fn(() => ({ max: 1 })),
}));
vi.mock("pg", () => ({ Pool: doubles.pool }));
vi.mock("@vercel/functions", () => ({ attachDatabasePool: doubles.attach }));
vi.mock("drizzle-orm/node-postgres", () => ({ drizzle: doubles.drizzle }));
vi.mock("@/lib/env", () => ({ getDatabaseConfig: doubles.config }));
vi.mock("@/lib/db/connection", () => ({ connectionOptions: doubles.options }));

const state = globalThis as typeof globalThis & { workmeshDb?: unknown };
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  delete state.workmeshDb;
});
afterEach(() => {
  delete state.workmeshDb;
  vi.unstubAllEnvs();
});

describe("lazy database lifecycle", () => {
  it("does not read configuration or create a pool on import", async () => {
    await import("@/lib/db/client");
    expect(doubles.config).not.toHaveBeenCalled();
    expect(doubles.pool).not.toHaveBeenCalled();
    expect(doubles.attach).not.toHaveBeenCalled();
  });

  it.each(["1", "0", undefined])(
    "reuses one pool and attaches only on Vercel (%s)",
    async (vercel) => {
      vi.stubEnv("VERCEL", vercel);
      const { getDatabase } = await import("@/lib/db/client");
      const first = getDatabase();
      expect(getDatabase()).toBe(first);
      // Next development module reloads also preserve the warm-process pool.
      vi.resetModules();
      expect((await import("@/lib/db/client")).getDatabase()).toBe(first);
      expect(doubles.pool).toHaveBeenCalledExactlyOnceWith({ max: 1 });
      expect(doubles.options).toHaveBeenCalledWith("synthetic-connection");
      expect(doubles.attach).toHaveBeenCalledTimes(vercel === "1" ? 1 : 0);
      if (vercel === "1")
        expect(doubles.attach).toHaveBeenCalledWith(
          doubles.pool.mock.results[0]!.value,
        );
    },
  );
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  connectionOptions,
  migrationTarget,
  parseConnection,
} from "@/lib/db/connection";
import { databaseOperation } from "@/lib/db/errors";

const app =
  "postgresql://postgres.example:test-placeholder@aws-0-example.pooler.supabase.com:6543/postgres";
const session = app.replace(":6543", ":5432");
describe("database safety configuration", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("requires the matching transaction pooler on Vercel without altering local config", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    expect(connectionOptions(app).max).toBe(1);
    for (const value of [
      session,
      app.replace("postgres.example", "postgres.foreign"),
      app.replace("/postgres", "/foreign"),
    ])
      expect(() => connectionOptions(value)).toThrow(/transaction pooler/);
    expect(connectionOptions(session, true).max).toBe(1);
    vi.stubEnv("VERCEL", "0");
    expect(connectionOptions(session).max).toBe(1);
  });
  it("logs only a closed failure code on Vercel while retaining the safe response", async () => {
    vi.stubEnv("VERCEL", "1");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      databaseOperation(async () => {
        throw { code: "28P01", message: "private-password-and-query" };
      }),
    ).rejects.toMatchObject({ code: "DATABASE_UNAVAILABLE" });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      JSON.stringify({ event: "database_unavailable", category: "28P01" }),
    );
  });
  it("detects transaction/session/direct modes without opening connections", () => {
    expect(parseConnection(app).mode).toBe("transaction");
    expect(parseConnection(session).mode).toBe("session");
    expect(
      parseConnection(
        "postgresql://postgres:placeholder@db.example.supabase.co:5432/postgres",
      ).mode,
    ).toBe("direct");
  });
  it("caps pools and retains certificate verification despite URI SSL parameters", () => {
    const options = connectionOptions(
      `${app}?sslmode=no-verify&sslrootcert=untrusted&ssl=false`,
    );
    expect(options.max).toBe(1);
    expect(options.ssl).toMatchObject({ rejectUnauthorized: true });
    expect(options.connectionString).not.toContain("sslmode");
    expect(options.connectionString).not.toContain("sslrootcert");
    expect((options.ssl as { ca: string }).ca).toContain("BEGIN CERTIFICATE");
    expect(
      connectionOptions(
        "postgresql://test:placeholder@127.0.0.1:5432/ai_work_os_test",
      ).ssl,
    ).toBe(false);
  });
  it("refuses transaction-pool migrations and mismatched Supabase projects", () => {
    const env = {
      DATABASE_URL: app,
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    };
    expect(() => migrationTarget(env)).toThrow(/Session pooler/);
    expect(
      migrationTarget({ ...env, DATABASE_MIGRATION_URL: session }),
    ).toMatchObject({ mode: "session", targetMatchesAuthProject: true });
    expect(() =>
      migrationTarget({
        ...env,
        DATABASE_MIGRATION_URL: session.replace(
          "postgres.example",
          "postgres.other",
        ),
      }),
    ).toThrow(/match/);
    expect(() =>
      migrationTarget({
        ...env,
        DATABASE_MIGRATION_URL: session.replace("/postgres", "/other"),
      }),
    ).toThrow(/match/);
  });
  it("does not include invalid private URI contents in errors", () => {
    expect(() => parseConnection("private-invalid-value")).toThrow(
      /configuration is invalid/,
    );
    try {
      parseConnection("private-invalid-value");
    } catch (error) {
      expect(String(error)).not.toContain("private-invalid-value");
    }
  });
  it.each(["ECONNREFUSED", "ENOTFOUND", "28P01", "08006", "57P03"])(
    "sanitizes recoverable DB error %s",
    async (code) => {
      await expect(
        databaseOperation(async () => {
          throw { cause: { code, message: "private details" } };
        }),
      ).rejects.toMatchObject({ code: "DATABASE_UNAVAILABLE" });
    },
  );
  it.each(["23505", "23503", "23514"])(
    "sanitizes integrity conflict %s",
    async (code) => {
      await expect(
        databaseOperation(async () => {
          throw { cause: { code, message: "private SQL" } };
        }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
    },
  );
});

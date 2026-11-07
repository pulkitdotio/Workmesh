import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authenticate } from "@/lib/auth/server";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
const id = "11111111-1111-4111-8111-111111111111";
const getUser = vi.fn();
const store = {
  getAll: vi.fn(() => [
    { name: "sb-example-auth-token", value: "test-cookie" },
  ]),
  set: vi.fn(),
};
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "test-publishable-placeholder",
  );
  getUser
    .mockReset()
    .mockResolvedValue({ data: { user: { id } }, error: null });
  vi.mocked(createClient).mockReturnValue({
    auth: { getUser },
  } as unknown as ReturnType<typeof createClient>);
  vi.mocked(createServerClient).mockReturnValue({
    auth: { getUser },
  } as unknown as ReturnType<typeof createServerClient>);
  vi.mocked(cookies).mockResolvedValue(
    store as unknown as Awaited<ReturnType<typeof cookies>>,
  );
});
afterEach(() => vi.unstubAllEnvs());

describe("verified identity boundary (SDK mocked; no claim of live Auth)", () => {
  it.each([
    ["production", true],
    ["development", false],
  ] as const)(
    "sets Secure on SSR writes in %s",
    async (environment, secure) => {
      vi.stubEnv("NODE_ENV", environment);
      await authenticate(
        new Request("http://localhost/api/me", {
          headers: { Cookie: "sb-example-auth-token=synthetic" },
        }),
      );
      expect(
        vi.mocked(createServerClient).mock.calls.at(-1)?.[2],
      ).toMatchObject({ cookieOptions: { secure } });
    },
  );
  it("rejects missing credentials before configuring an external client", async () => {
    await expect(
      authenticate(new Request("http://localhost/api/me")),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(createClient).not.toHaveBeenCalled();
    expect(createServerClient).not.toHaveBeenCalled();
  });
  it.each([
    "Basic fake",
    "Bearer",
    "Bearer fake,other",
    `Bearer ${"a".repeat(8193)}`,
  ])("rejects malformed authorization header (%#)", async (header) => {
    await expect(
      authenticate(
        new Request("http://localhost/api/me", {
          headers: { Authorization: header },
        }),
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
  it.each(["invalid_token", "jwt_expired"])(
    'rejects the SDK verification result "%s"',
    async (code) => {
      getUser.mockResolvedValue({
        data: { user: null },
        error: { name: "AuthApiError", status: 401, code },
      });
      await expect(
        authenticate(
          new Request("http://localhost/api/me", {
            headers: { Authorization: "Bearer test-token" },
          }),
        ),
      ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    },
  );
  it("uses only the verified Supabase ID and ignores forged user/role headers", async () => {
    const actor = await authenticate(
      new Request("http://localhost/api/me", {
        headers: {
          Authorization: "Bearer test-token",
          "x-user-id": "forged",
          "x-role": "owner",
        },
      }),
    );
    expect(actor).toEqual({ userId: id, method: "bearer" });
    expect(Object.isFrozen(actor)).toBe(true);
    expect(getUser).toHaveBeenCalledWith("test-token");
    expect(cookies).not.toHaveBeenCalled();
  });
  it("rejects a forged identity header without authentication", async () => {
    await expect(
      authenticate(
        new Request("http://localhost/api/me", {
          headers: { "x-user-id": id },
        }),
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
  it("does not fall back to cookies after an invalid bearer token", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { status: 401 } });
    await expect(
      authenticate(
        new Request("http://localhost/api/me", {
          headers: {
            Authorization: "Bearer invalid",
            Cookie: "sb-example-auth-token=test",
          },
        }),
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(createServerClient).not.toHaveBeenCalled();
  });
  it("uses SSR cookies and persists refreshed cookie writes", async () => {
    const actor = await authenticate(
      new Request("http://localhost/api/me", {
        headers: { Cookie: "sb-example-auth-token=test" },
      }),
    );
    expect(actor.method).toBe("cookie");
    expect(getUser).toHaveBeenCalledWith(undefined);
    const options = vi.mocked(createServerClient).mock.calls[0]![2] as {
      cookies: {
        getAll: () => unknown;
        setAll: (
          values: { name: string; value: string; options: object }[],
          headers: object,
        ) => void;
      };
    };
    expect(options.cookies.getAll()).toEqual(store.getAll());
    options.cookies.setAll(
      [
        {
          name: "refreshed",
          value: "test-refreshed-token",
          options: { path: "/" },
        },
      ],
      {},
    );
    expect(store.set).toHaveBeenCalledWith(
      "refreshed",
      "test-refreshed-token",
      { path: "/" },
    );
  });
  it.each([
    { name: "AuthRetryableFetchError", status: 0 },
    { status: 503 },
    { status: 429 },
  ])("maps service outages to a recoverable safe error (%#)", async (error) => {
    getUser.mockResolvedValue({ data: { user: null }, error });
    await expect(
      authenticate(
        new Request("http://localhost/api/me", {
          headers: { Authorization: "Bearer test" },
        }),
      ),
    ).rejects.toMatchObject({ code: "AUTH_UNAVAILABLE" });
  });
});

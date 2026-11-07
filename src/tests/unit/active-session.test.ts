import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { authenticate } from "@/lib/auth/server";
import { getDatabase } from "@/lib/db/client";
vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDatabase: vi.fn() }));
const id = "11111111-1111-4111-8111-111111111111",
  sid = "22222222-2222-4222-8222-222222222222",
  getUser = vi.fn(),
  execute = vi.fn();
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "synthetic-publishable");
  getUser
    .mockReset()
    .mockResolvedValue({ data: { user: { id } }, error: null });
  execute.mockReset().mockResolvedValue({ rows: [{ alive: true }] });
  vi.mocked(createClient).mockReturnValue({
    auth: { getUser },
  } as unknown as ReturnType<typeof createClient>);
  vi.mocked(getDatabase).mockReturnValue({ execute } as unknown as ReturnType<
    typeof getDatabase
  >);
});
afterEach(() => vi.unstubAllEnvs());
const request = (claims: object) =>
  new Request("http://localhost/api/test", {
    headers: {
      Authorization: `Bearer header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.synthetic`,
    },
  });
describe("sensitive AI live-session check (Auth/DB mocked, no signed-token claim)", () => {
  it("checks the verified user's session row and token expiry", async () => {
    await expect(
      authenticate(request({ sub: id, session_id: sid, exp: 4000000000 }), {
        liveSession: true,
      }),
    ).resolves.toMatchObject({ userId: id });
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledTimes(1);
  });
  it("denies signed-out or expired session rows", async () => {
    execute.mockResolvedValue({ rows: [{ alive: false }] });
    await expect(
      authenticate(request({ sub: id, session_id: sid, exp: 4000000000 }), {
        liveSession: true,
      }),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
  it.each([
    { sub: sid, session_id: sid, exp: 4000000000 },
    { sub: id, session_id: "forged", exp: 4000000000 },
    { sub: id, session_id: sid },
    { sub: id, session_id: sid, exp: -1 },
  ])("rejects invalid verified-token claims %#", async (claims) => {
    await expect(
      authenticate(request(claims), { liveSession: true }),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(execute).not.toHaveBeenCalled();
  });
  it("never reads session claims/DB after failed trusted verification", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { status: 401 } });
    await expect(
      authenticate(request({ sub: id, session_id: sid, exp: 4000000000 }), {
        liveSession: true,
      }),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(execute).not.toHaveBeenCalled();
  });
  it("maps unavailable session verification safely", async () => {
    execute.mockRejectedValue(new Error("PRIVATE DATABASE URL"));
    await expect(
      authenticate(request({ sub: id, session_id: sid, exp: 4000000000 }), {
        liveSession: true,
      }),
    ).rejects.toMatchObject({
      code: "AUTH_UNAVAILABLE",
      message: "Authentication is temporarily unavailable.",
    });
  });
});

import { describe, expect, it, vi } from "vitest";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import { reverifyActor } from "@/lib/auth/reverify";
import { ApiError } from "@/lib/api/errors";
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
describe("post-provider identity verification (offline)", () => {
  it("preserves the actor when a trusted internal caller has no callback", async () => {
    expect(await reverifyActor(actor)).toBe(actor);
  });
  it("requires the same verified principal after refresh", async () => {
    const verify = vi.fn().mockResolvedValue({ ...actor, method: "cookie" });
    expect(await reverifyActor(actor, verify)).toEqual({
      ...actor,
      method: "cookie",
    });
    expect(verify).toHaveBeenCalledTimes(1);
  });
  it("rejects an identity swap", async () => {
    await expect(
      reverifyActor(
        actor,
        async () =>
          ({
            ...actor,
            userId: "22222222-2222-4222-8222-222222222222",
          }) as AuthenticatedActor,
      ),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
  it.each(["UNAUTHENTICATED", "AUTH_UNAVAILABLE"] as const)(
    "propagates safe %s without retaining provider authority",
    async (code) => {
      await expect(
        reverifyActor(actor, async () => {
          throw new ApiError(code);
        }),
      ).rejects.toMatchObject({ code });
    },
  );
});

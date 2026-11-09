import { describe, expect, it, vi } from "vitest";
import { createRequester, queryString } from "@/frontend/api/client";
import { ClientError } from "@/frontend/api/errors";
import {
  canAdmin,
  canDeleteWorkspace,
  canEdit,
  type Role,
} from "@/frontend/api/types";
import { authMessage, safeReturnTo } from "@/frontend/auth/client";

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json",
      "x-request-id": "fixture-request",
    },
  });

describe("browser API boundary", () => {
  it("sends only same-origin bearer requests and preserves flat cursor pages", async () => {
    const page = {
      data: [],
      pagination: { limit: 20, nextCursor: "opaque+/==" },
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json(page));
    const call = createRequester({
      token: async () => "synthetic-test-token",
      fetcher,
    });
    expect(await call<"get__api_workspaces">("GET", "/api/workspaces")).toEqual(
      page,
    );
    const init = fetcher.mock.calls[0]![1]!;
    expect(init.credentials).toBe("omit");
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer synthetic-test-token",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(
      call<"get__api_me">("GET", "https://foreign.invalid/api/me"),
    ).rejects.toMatchObject({ code: "INVALID_PATH" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not retry costly mutations, and preserves safe error codes/request IDs", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      json(
        {
          error: { code: "AI_QUOTA_EXCEEDED", message: "Try again later." },
          requestId: "safe-request-id",
        },
        429,
      ),
    );
    const call = createRequester({
      token: async () => "synthetic-test-token",
      fetcher,
    });
    await expect(
      call<"post__api_workspaces_workspaceId_ai_plan_proposals">(
        "POST",
        "/api/workspaces/id/ai/plan-proposals",
        { brief: "Plan a synthetic release", targetProjectId: null },
      ),
    ).rejects.toMatchObject({
      code: "AI_QUOTA_EXCEEDED",
      requestId: "safe-request-id",
      status: 429,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("clears the session boundary on 401 without replaying approval", async () => {
    const expired = vi.fn();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        json(
          { error: { code: "UNAUTHENTICATED", message: "Sign in again." } },
          401,
        ),
      );
    const call = createRequester({
      token: async () => "synthetic-test-token",
      fetcher,
      expired,
    });
    await expect(
      call<"post__api_workspaces_workspaceId_ai_plan_proposals_proposalId_approve">(
        "POST",
        "/api/workspaces/id/ai/plan-proposals/proposal/approve",
        {},
      ),
    ).rejects.toMatchObject({ status: 401 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(expired).toHaveBeenCalledOnce();
  });

  it("does not contact the API without a session", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const expired = vi.fn();
    const call = createRequester({ token: async () => null, fetcher, expired });
    await expect(call<"get__api_me">("GET", "/api/me")).rejects.toBeInstanceOf(
      ClientError,
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(expired).toHaveBeenCalledOnce();
  });

  it("refreshes permissions on 403 without replaying the denied mutation or expiring a valid session", async () => {
    const denied = vi.fn();
    const expired = vi.fn();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      json(
        {
          error: {
            code: "FORBIDDEN",
            message: "This role cannot perform this action.",
          },
        },
        403,
      ),
    );
    const call = createRequester({
      token: async () => "synthetic-test-token",
      fetcher,
      denied,
      expired,
    });
    await expect(
      call<"post__api_workspaces_workspaceId_ai_plan_proposals">(
        "POST",
        "/api/workspaces/id/ai/plan-proposals",
        { brief: "Synthetic plan", targetProjectId: null },
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(denied).toHaveBeenCalledWith("/api/workspaces/id/ai/plan-proposals");
    expect(expired).not.toHaveBeenCalled();
  });

  it("handles platform HTML errors without displaying their contents", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("<html>private upstream diagnostic</html>", {
        status: 502,
      }),
    );
    const call = createRequester({
      token: async () => "synthetic-test-token",
      fetcher,
    });
    await expect(call<"get__api_me">("GET", "/api/me")).rejects.toMatchObject({
      code: "HTTP_ERROR",
      status: 502,
      message: "The service could not complete this request. Try again later.",
    });
  });

  it("does not replay an interrupted mutation with an uncertain outcome", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("network unavailable"));
    const call = createRequester({
      token: async () => "synthetic-test-token",
      fetcher,
    });
    await expect(
      call<"post__api_workspaces">("POST", "/api/workspaces", {
        name: "Synthetic team",
      }),
    ).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      message:
        "Connection interrupted. Check the current record before trying this action again.",
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("explains a failed read without suggesting a write occurred", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("network unavailable"));
    const call = createRequester({
      token: async () => "synthetic-test-token",
      fetcher,
    });
    await expect(call<"get__api_me">("GET", "/api/me")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      message:
        "Connection interrupted. Check your connection and try loading again.",
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("preserves opaque cursors without double encoding or duplicate keys", () => {
    const query = queryString({
      cursor: "opaque+/==",
      status: "todo",
      assigneeId: undefined,
    });
    expect(new URLSearchParams(query).get("cursor")).toBe("opaque+/==");
    expect(new URLSearchParams(query).getAll("status")).toEqual(["todo"]);
    expect(queryString()).toBe("");
  });
});

describe("UI permissions supplement server authorization", () => {
  it.each(["owner", "admin", "member", "viewer"] as Role[])(
    "gates the supported actions for %s",
    (role) => {
      expect(canEdit(role)).toBe(role !== "viewer");
      expect(canAdmin(role)).toBe(["owner", "admin"].includes(role));
      expect(canDeleteWorkspace(role)).toBe(role === "owner");
    },
  );
});

describe("authentication recovery", () => {
  it("preserves validated task and risk-path identifiers while dropping credentials and arbitrary queries", () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const path = "/app/w/workspace/projects/project/dependencies";
    expect(
      safeReturnTo(
        `${path}?task=${id}&token=must-not-forward&question=private`,
      ),
    ).toBe(`${path}?task=${id}`);
    expect(
      new URL(
        safeReturnTo(`${path}?path=${id},${id}`),
        "https://local.invalid",
      ).searchParams.get("path"),
    ).toBe(`${id},${id}`);
  });
  it("drops malformed or repeated resource identifiers", () => {
    expect(
      safeReturnTo("/app?task=not-a-uuid&path=https://foreign.invalid"),
    ).toBe("/app");
    expect(safeReturnTo("/app?task=a&task=b")).toBe("/app");
  });
  it.each([
    "https://foreign.invalid",
    "//foreign.invalid",
    "/\\foreign.invalid",
    "/",
    "/application",
    "javascript:alert(1)",
  ])("rejects unsafe return destination %s", (value) =>
    expect(safeReturnTo(value)).toBe("/app"),
  );
  it("retains only an in-app pathname, without query secrets", () => {
    expect(
      safeReturnTo("/app/w/workspace/projects?token=must-not-forward#fragment"),
    ).toBe("/app/w/workspace/projects");
    expect(safeReturnTo("/app")).toBe("/app");
  });
  it("uses safe, actionable Auth messages", () => {
    expect(authMessage("email_not_confirmed")).toMatch(/Confirm your email/);
    expect(authMessage("unknown-private-upstream-detail")).not.toContain(
      "unknown-private",
    );
  });
});

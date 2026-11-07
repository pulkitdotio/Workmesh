import { beforeEach, describe, it, expect, vi } from "vitest";
import { authenticate } from "@/lib/auth/server";
import { ApiError } from "@/lib/api/errors";
import type { AuthenticatedActor } from "@/lib/auth/actor";
import {
  documentService,
  indexingService,
  searchService,
} from "@/modules/documents/runtime";
import {
  GET as list,
  POST as create,
} from "../../../app/api/workspaces/[workspaceId]/documents/route";
import {
  GET as get,
  PATCH as update,
  DELETE as remove,
} from "../../../app/api/workspaces/[workspaceId]/documents/[documentId]/route";
import { POST as reindex } from "../../../app/api/workspaces/[workspaceId]/documents/[documentId]/reindex/route";
import { POST as search } from "../../../app/api/workspaces/[workspaceId]/search/route";
vi.mock("@/lib/auth/server", () => ({ authenticate: vi.fn() }));
vi.mock("@/modules/documents/runtime", () => ({
  documentService: vi.fn(),
  indexingService: vi.fn(),
  searchService: vi.fn(),
}));
const actor = {
  userId: "11111111-1111-4111-8111-111111111111",
  method: "bearer",
} as AuthenticatedActor;
const ids = {
    workspaceId: "22222222-2222-4222-8222-222222222222",
    documentId: "33333333-3333-4333-8333-333333333333",
  },
  context = { params: Promise.resolve(ids) };
const routes = [
  ["GET", list],
  ["POST", create],
  ["GET", get],
  ["PATCH", update],
  ["DELETE", remove],
  ["POST", reindex],
  ["POST", search],
] as const;
beforeEach(() => {
  vi.mocked(authenticate).mockResolvedValue(actor);
});
describe("document/index/search HTTP middleware (mocked services, no network)", () => {
  it.each(routes)(
    "requires verified Auth on %s %#",
    async (method, handler) => {
      vi.mocked(authenticate).mockRejectedValue(
        new ApiError("UNAUTHENTICATED"),
      );
      const response = await handler(
        new Request("http://localhost/api/test", { method }),
        context,
      );
      expect(response.status).toBe(401);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(documentService).not.toHaveBeenCalled();
      expect(indexingService).not.toHaveBeenCalled();
      expect(searchService).not.toHaveBeenCalled();
    },
  );
  it.each(routes.filter(([method]) => method !== "GET"))(
    "requires same-origin cookie requests on %s %#",
    async (method, handler) => {
      vi.mocked(authenticate).mockResolvedValue({
        ...actor,
        method: "cookie",
      } as AuthenticatedActor);
      const response = await handler(
        new Request("http://localhost/api/test", {
          method,
          headers: { origin: "https://foreign.example" },
        }),
        context,
      );
      expect(response.status).toBe(403);
      expect(documentService).not.toHaveBeenCalled();
      expect(indexingService).not.toHaveBeenCalled();
      expect(searchService).not.toHaveBeenCalled();
    },
  );
  it("forwards create payload and only server-verified actor", async () => {
    const fn = vi
      .fn()
      .mockResolvedValue({ id: ids.documentId, indexStatus: "pending" });
    vi.mocked(documentService).mockResolvedValue({
      create: fn,
    } as unknown as Awaited<ReturnType<typeof documentService>>);
    const body = { title: "Launch", body: "Synthetic text", projectId: null },
      response = await create(
        new Request("http://localhost/api/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        context,
      );
    expect(response.status).toBe(201);
    expect(fn).toHaveBeenCalledWith(actor, ids.workspaceId, body);
  });
  it("returns metadata pagination without wrapping the page twice", async () => {
    const page = { data: [], pagination: { limit: 2, nextCursor: null } },
      fn = vi.fn().mockResolvedValue(page);
    vi.mocked(documentService).mockResolvedValue({
      list: fn,
    } as unknown as Awaited<ReturnType<typeof documentService>>);
    const response = await list(
      new Request("http://localhost/api/test?limit=2"),
      context,
    );
    expect(await response.json()).toEqual(page);
    expect(fn).toHaveBeenCalledWith(actor, ids.workspaceId, { limit: "2" });
  });
  it.each([create, update])(
    "bounds document write bodies at actual UTF-8 bytes %#",
    async (handler) => {
      const response = await handler(
        new Request("http://localhost/api/test", {
          method: handler === create ? "POST" : "PATCH",
          headers: { "content-type": "application/json" },
          body: '"' + "x".repeat(131073) + '"',
        }),
        context,
      );
      expect(response.status).toBe(413);
    },
  );
  it.each([{ provider: "gemini" }, { force: true }, { userId: actor.userId }])(
    "requires exact empty JSON for reindex %#",
    async (body) => {
      const response = await reindex(
        new Request("http://localhost/api/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        context,
      );
      expect(response.status).toBe(400);
      expect(indexingService).not.toHaveBeenCalled();
    },
  );
  it("forwards exact authorized document IDs for indexing", async () => {
    const fn = vi.fn().mockResolvedValue({ indexStatus: "indexed" });
    vi.mocked(indexingService).mockResolvedValue({
      reindex: fn,
    } as unknown as Awaited<ReturnType<typeof indexingService>>);
    const response = await reindex(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
      context,
    );
    expect(response.status).toBe(200);
    expect(fn).toHaveBeenCalledWith(
      actor,
      ids.workspaceId,
      ids.documentId,
      expect.any(Function),
    );
  });
  it("redacts query embedding failures instead of returning fabricated results", async () => {
    const fn = vi
      .fn()
      .mockRejectedValue(new ApiError("EMBEDDING_QUOTA_EXCEEDED"));
    vi.mocked(searchService).mockResolvedValue({
      search: fn,
    } as unknown as Awaited<ReturnType<typeof searchService>>);
    const response = await search(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: "QA", limit: 5 }),
      }),
      context,
    );
    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe("EMBEDDING_QUOTA_EXCEEDED");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import {
  errorResponse,
  successResponse,
  withApiHandler,
} from "@/lib/api/responses";
import { validateInput } from "@/lib/api/validation";

describe("API contract", () => {
  it("wraps success data", async () => {
    const response = successResponse({ id: "example" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: "example" } });
  });

  it("returns stable validation errors and matching request IDs", async () => {
    const response = errorResponse(new ApiError("INVALID_REQUEST"));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: "INVALID_REQUEST",
        message: "The request is invalid.",
        details: null,
      },
      requestId: response.headers.get("x-request-id"),
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it.each([
    new Error("private database URL"),
    "private token",
    { password: "private" },
    null,
  ])("hides unexpected error contents (%#)", async (error) => {
    const response = errorResponse(error);
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error).toEqual({
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred.",
      details: null,
    });
    expect(JSON.stringify(body)).not.toContain("private");
  });

  it("handles rejected async operations", async () => {
    const handler = withApiHandler(async () => {
      throw new Error("private provider failure");
    });
    const response = await handler();
    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe("INTERNAL_ERROR");
  });

  it("validates and transforms input through Zod", () => {
    expect(
      validateInput(z.object({ name: z.string().trim().min(1) }), {
        name: " Example ",
      }),
    ).toEqual({ name: "Example" });
  });

  it("does not leak rejected values or custom Zod messages", async () => {
    const schema = z.string().max(1, "private schema context");
    const handler = withApiHandler(() =>
      validateInput(schema, "private rejected value"),
    );
    const response = await handler();
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_REQUEST");
    expect(JSON.stringify(body)).not.toContain("private");
  });
});

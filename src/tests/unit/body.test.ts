import { describe, expect, it, vi } from "vitest";
import { readJson } from "@/lib/api/body";

describe("bounded request JSON", () => {
  it("bounds total stream-read time, including a stalled body", async () => {
    vi.useFakeTimers();
    try {
      const request = new Request("http://localhost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: new ReadableStream(),
        duplex: "half",
      } as RequestInit);
      const result = expect(readJson(request)).rejects.toMatchObject({
        code: "REQUEST_TIMEOUT",
      });
      await vi.advanceTimersByTimeAsync(5001);
      await result;
    } finally {
      vi.useRealTimers();
    }
  });
  it("accepts small JSON and rejects malformed JSON and content types", async () => {
    const request = (body: string, contentType = "application/json") =>
      new Request("http://localhost", {
        method: "POST",
        headers: { "Content-Type": contentType },
        body,
      });
    expect(await readJson(request('{"name":"Team"}'))).toEqual({
      name: "Team",
    });
    await expect(readJson(request("{"))).rejects.toMatchObject({
      code: "INVALID_REQUEST",
    });
    await expect(readJson(request("{}", "text/plain"))).rejects.toMatchObject({
      code: "INVALID_REQUEST",
    });
  });
  it("limits actual UTF-8 bytes even without a Content-Length header", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "中".repeat(1000) }),
    });
    await expect(readJson(request)).rejects.toMatchObject({
      code: "PAYLOAD_TOO_LARGE",
    });
  });
});

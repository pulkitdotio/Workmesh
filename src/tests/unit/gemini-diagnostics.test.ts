import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiProvider, boundedGeminiFetch } from "@/modules/ai/gemini";
import {
  developmentDiagnosticReporter,
  type ProviderDiagnostic,
} from "@/modules/ai/diagnostics";
import { describeError } from "@/lib/api/errors";
import { mockPlan } from "@/modules/ai/mock";
import { generateBounded, GENERATION_LIMITS } from "@/modules/ai/provider";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const secret = "unit-secret-must-never-appear";
function fixture() {
  const diagnostics: ProviderDiagnostic[] = [];
  return {
    diagnostics,
    provider: new GeminiProvider(
      secret,
      "gemini-3.8-flash",
      undefined,
      (value) => diagnostics.push(value),
    ),
  };
}
function sdkBody(text = JSON.stringify(mockPlan)) {
  return JSON.stringify({
    candidates: [
      { finishReason: "STOP", content: { role: "model", parts: [{ text }] } },
    ],
  });
}
describe("real installed SDK and safe development diagnostics (no live quota)", () => {
  it("allows a valid response after the former 20-second deadline", async () => {
    await import("@google/genai");
    vi.useFakeTimers();
    let settled = false;
    const fetch = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          setTimeout(() => resolve(new Response(sdkBody())), 25000);
        }),
    );
    vi.stubGlobal("fetch", fetch);
    const provider = new GeminiProvider(secret, "gemini-3.5-flash-lite");
    const result = generateBounded(provider, "Synthetic").finally(() => {
      settled = true;
    });
    const checked = expect(result).resolves.toBe(JSON.stringify(mockPlan));
    await vi.advanceTimersByTimeAsync(20001);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    await checked;
    expect(GENERATION_LIMITS.liveHttpTimeoutMs).toBe(75000);
    expect(GENERATION_LIMITS.leaseSeconds * 1000).toBeGreaterThan(
      GENERATION_LIMITS.liveHttpTimeoutMs,
    );
  });
  it("coordinates SDK, custom fetch and outer abort at 45 seconds without retries", async () => {
    await import("@google/genai");
    vi.useFakeTimers();
    const deadline = vi.spyOn(AbortSignal, "timeout");
    let transportSignal: AbortSignal | undefined;
    const fetch = vi.fn().mockImplementation(
      (_input: unknown, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          transportSignal = init.signal!;
          transportSignal.addEventListener(
            "abort",
            () => reject(new DOMException(secret, "AbortError")),
            { once: true },
          );
        }),
    );
    vi.stubGlobal("fetch", fetch);
    const diagnostics: ProviderDiagnostic[] = [];
    const provider = new GeminiProvider(
      secret,
      "gemini-3.5-flash-lite",
      undefined,
      (value) => diagnostics.push(value),
    );
    const checked = expect(
      generateBounded(provider, "Synthetic"),
    ).rejects.toMatchObject({ code: "AI_TIMEOUT" });
    await vi.advanceTimersByTimeAsync(44999);
    expect(transportSignal?.aborted).toBe(false);
    expect(deadline).toHaveBeenCalledWith(45000);
    await vi.advanceTimersByTimeAsync(1);
    await checked;
    expect(transportSignal?.aborted).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(diagnostics[0]).toMatchObject({
      label: "timeout",
      upstreamHttpStatus: null,
    });
  });
  it.each([
    [
      400,
      "INVALID_ARGUMENT",
      "AI_PROVIDER_REQUEST_REJECTED",
      "upstream_invalid_request",
    ],
    [401, "UNAUTHENTICATED", "AI_NOT_CONFIGURED", "upstream_authentication"],
    [403, "PERMISSION_DENIED", "AI_NOT_CONFIGURED", "upstream_permission"],
    [404, "NOT_FOUND", "AI_MODEL_UNAVAILABLE", "upstream_model_missing"],
    [408, "DEADLINE_EXCEEDED", "AI_TIMEOUT", "timeout"],
    [
      422,
      "INVALID_ARGUMENT",
      "AI_PROVIDER_REQUEST_REJECTED",
      "upstream_invalid_request",
    ],
    [429, "RESOURCE_EXHAUSTED", "AI_QUOTA_EXCEEDED", "upstream_quota"],
    [500, "INTERNAL", "AI_UNAVAILABLE", "upstream_error"],
    [503, "UNAVAILABLE", "AI_UNAVAILABLE", "upstream_unavailable"],
    [504, "DEADLINE_EXCEEDED", "AI_TIMEOUT", "timeout"],
  ])(
    "classifies actual HTTP %i through SDK without retries",
    async (status, category, code, label) => {
      const fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: status,
              status: category,
              message: secret,
              details: [secret],
            },
          }),
          { status },
        ),
      );
      vi.stubGlobal("fetch", fetch);
      const { provider, diagnostics } = fixture();
      const error = await provider
        .generate("Synthetic", new AbortController().signal)
        .catch((e: unknown) => e);
      expect(error).toMatchObject({ code });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(diagnostics).toEqual([
        {
          label,
          upstreamHttpStatus: status,
          apiCategory: category,
          elapsedMs: expect.any(Number),
          fieldPaths: [],
        },
      ]);
      expect(JSON.stringify([diagnostics, describeError(error)])).not.toContain(
        secret,
      );
    },
  );
  it.each([
    "ENOTFOUND",
    "EAI_AGAIN",
    "CERT_HAS_EXPIRED",
    "SELF_SIGNED_CERT_IN_CHAIN",
    "ERR_TLS_CERT_ALTNAME_INVALID",
    "ECONNRESET",
    "ECONNREFUSED",
    undefined,
  ])("distinguishes transport code %s from upstream 503", async (code) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(
        new TypeError(secret, {
          cause: { code, message: secret, url: secret },
        }),
      ),
    );
    const { provider, diagnostics } = fixture();
    await expect(
      provider.generate("Synthetic", new AbortController().signal),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
    const label = ["ENOTFOUND", "EAI_AGAIN"].includes(code ?? "")
      ? "network_dns"
      : [
            "CERT_HAS_EXPIRED",
            "SELF_SIGNED_CERT_IN_CHAIN",
            "ERR_TLS_CERT_ALTNAME_INVALID",
          ].includes(code ?? "")
        ? "network_tls"
        : code
          ? "network_connection"
          : "network_or_fetch";
    expect(diagnostics[0]).toMatchObject({
      label,
      upstreamHttpStatus: null,
      apiCategory: null,
    });
    expect(JSON.stringify(diagnostics)).not.toContain(secret);
  });
  it("does not accept an SDK exception's status as transport-observed HTTP", async () => {
    const report = vi.fn();
    const provider = new GeminiProvider(
      secret,
      "gemini-3.8-flash",
      async () => {
        throw Object.assign(new Error(secret), { status: 503 });
      },
      report,
    );
    await expect(
      provider.generate("Synthetic", new AbortController().signal),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
    expect(report).toHaveBeenCalledWith({
      label: "sdk_error",
      upstreamHttpStatus: null,
      apiCategory: null,
      elapsedMs: expect.any(Number),
      fieldPaths: [],
    });
  });
  it.each([
    ["not JSON", "response_json"],
    ["{}", "response_format"],
    [sdkBody("not JSON"), "response_json"],
    [sdkBody("{}"), "plan_schema"],
    ["x".repeat(131073), "response_limit"],
  ])("classifies bounded invalid success payload %#", async (body, label) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));
    const { provider, diagnostics } = fixture();
    await expect(
      provider.generate("Synthetic", new AbortController().signal),
    ).rejects.toMatchObject({ code: "AI_INVALID_RESPONSE" });
    expect(diagnostics[0]).toMatchObject({
      label,
      upstreamHttpStatus: 200,
      apiCategory: null,
    });
  });
  it.each([
    "not JSON",
    "x".repeat(131073),
    JSON.stringify({ error: { status: secret, message: secret } }),
  ])(
    "preserves observed HTTP even with an unusable error body %#",
    async (body) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(new Response(body, { status: 503 })),
      );
      const { provider, diagnostics } = fixture();
      await expect(
        provider.generate("Synthetic", new AbortController().signal),
      ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
      expect(diagnostics[0]).toMatchObject({
        label: "upstream_unavailable",
        upstreamHttpStatus: 503,
        apiCategory: null,
      });
      expect(JSON.stringify(diagnostics)).not.toContain(secret);
    },
  );
  it("classifies abort before a response without inventing HTTP status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new DOMException(secret, "AbortError")),
    );
    const { provider, diagnostics } = fixture();
    await expect(
      provider.generate("Synthetic", new AbortController().signal),
    ).rejects.toMatchObject({ code: "AI_TIMEOUT" });
    expect(diagnostics[0]).toMatchObject({
      label: "timeout",
      upstreamHttpStatus: null,
    });
  });
  it("retains the deadline through response body reading", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.error(new DOMException(secret, "TimeoutError"));
            },
          }),
        ),
      ),
    );
    const { provider, diagnostics } = fixture();
    await expect(
      provider.generate("Synthetic", new AbortController().signal),
    ).rejects.toMatchObject({ code: "AI_TIMEOUT" });
    expect(diagnostics[0]).toMatchObject({
      label: "timeout",
      upstreamHttpStatus: 200,
    });
  });
  it("observes success and validates the plan without altering SDK text", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(sdkBody())));
    const { provider, diagnostics } = fixture();
    expect(
      await provider.generate("Synthetic", new AbortController().signal),
    ).toBe(JSON.stringify(mockPlan));
    expect(diagnostics[0]).toMatchObject({
      label: "success",
      upstreamHttpStatus: 200,
      apiCategory: null,
    });
  });
  it("rejects a custom transport destination before fetching", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const observe = vi.fn();
    await expect(
      boundedGeminiFetch(
        "https://user:password@generativelanguage.googleapis.com/api",
        undefined,
        observe,
      ),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
    expect(observe).toHaveBeenCalledWith({ label: "transport_configuration" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("requires explicit development opt-in and selects only safe fields", () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    for (const env of [
      {},
      { NODE_ENV: "production", AI_PROVIDER_DIAGNOSTICS: "true" },
      { NODE_ENV: "test", AI_PROVIDER_DIAGNOSTICS: "true" },
      { NODE_ENV: "development" },
    ])
      expect(developmentDiagnosticReporter(env)).toBeUndefined();
    developmentDiagnosticReporter({
      NODE_ENV: "development",
      AI_PROVIDER_DIAGNOSTICS: "true",
    })!({
      label: "upstream_unavailable",
      upstreamHttpStatus: 503,
      apiCategory: "UNAVAILABLE",
      elapsedMs: 12,
      fieldPaths: [],
      ...{ message: secret, body: secret },
    });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]).toEqual([
      "AI_PROVIDER_DIAGNOSTIC",
      JSON.stringify({
        label: "upstream_unavailable",
        upstreamHttpStatus: 503,
        apiCategory: "UNAVAILABLE",
        elapsedMs: 12,
        fieldPaths: [],
      }),
    ]);
  });
  it("extracts only allowlisted canonical roots from structured BadRequest violations", async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            status: "INVALID_ARGUMENT",
            message: secret,
            details: [
              {
                "@type": "type.googleapis.com/google.rpc.BadRequest",
                fieldViolations: [
                  {
                    field:
                      "generationConfig.responseJsonSchema.properties.tasks.items",
                    description: secret,
                  },
                  {
                    field:
                      "generation_config.response_json_schema.properties.private",
                    description: secret,
                  },
                  {
                    field: "generation_config.max_output_tokens",
                    description: secret,
                  },
                  { field: "contents[0].parts[0].text", description: secret },
                  { field: secret, description: secret },
                  { field: "https://private.invalid/?key=" + secret },
                  {
                    field:
                      "generationConfig.responseJsonSchema" + "x".repeat(600),
                  },
                ],
              },
              {
                "@type": "unrecognized",
                fieldViolations: [{ field: "model", description: secret }],
              },
            ],
          },
        }),
        { status: 400 },
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const { provider, diagnostics } = fixture();
    const error = await provider
      .generate("Synthetic", new AbortController().signal)
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "AI_PROVIDER_REQUEST_REJECTED" });
    expect(diagnostics[0]).toMatchObject({
      label: "upstream_invalid_request",
      apiCategory: "INVALID_ARGUMENT",
      upstreamHttpStatus: 400,
      fieldPaths: [
        "contents",
        "generation_config.max_output_tokens",
        "generation_config.response_json_schema",
      ],
    });
    expect(JSON.stringify(diagnostics)).not.toContain(secret);
    expect(describeError(error)).toMatchObject({
      status: 502,
      code: "AI_PROVIDER_REQUEST_REJECTED",
    });
    expect(JSON.stringify(describeError(error))).not.toContain("fieldPaths");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("ignores a broken diagnostic sink", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(sdkBody())));
    const provider = new GeminiProvider(
      secret,
      "gemini-3.8-flash",
      undefined,
      () => {
        throw new Error(secret);
      },
    );
    expect(
      await provider.generate("Synthetic", new AbortController().signal),
    ).toBe(JSON.stringify(mockPlan));
  });
});

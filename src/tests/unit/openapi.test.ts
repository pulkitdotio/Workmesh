import { describe, expect, it } from "vitest";
import SwaggerParser from "@apidevtools/swagger-parser";
import YAML from "yaml";
import { readFileSync } from "node:fs";
import { responseContract } from "../../../scripts/lib/api-contract";
import {
  buildOpenAPI,
  implementedOperations,
  documentedOperations,
} from "../../../scripts/lib/openapi";
describe("OpenAPI source/route contract, no external services", () => {
  it("imports with ordinary bounded YAML defaults, without raising alias limits", () => {
    const parsed = YAML.parse(readFileSync("docs/openapi.yaml", "utf8"));
    expect(Object.keys(parsed.paths)).toHaveLength(28);
    expect(parsed.info.version).toBe("0.8.0");
  });
  it("validates the actual 3.1 document/local refs and rejects response-shape drift", async () => {
    await SwaggerParser.validate("docs/openapi.yaml", {
      resolve: { external: false },
    });
    const contract = await responseContract();
    expect(() =>
      contract.validate("GET", "/api/health", 200, { data: { status: "ok" } }),
    ).not.toThrow();
    expect(() =>
      contract.validate("GET", "/api/health", 200, {
        data: { status: "fictional" },
      }),
    ).toThrow();
    expect(() =>
      contract.validate(
        "POST",
        "/api/workspaces/11111111-1111-4111-8111-111111111111/ai/ask",
        401,
        {
          error: { code: "FORGED_ERROR_CODE", message: "bad", details: null },
          requestId: "not-a-uuid",
        },
      ),
    ).toThrow();
  });
  it("covers every actual route/method with no imaginary endpoint", () =>
    expect(documentedOperations()).toEqual(implementedOperations()));
  it("defines unique operation IDs, path/auth/role and safe error contracts", () => {
    const spec = buildOpenAPI(),
      ids: string[] = [];
    for (const [path, item] of Object.entries(spec.paths))
      for (const operation of Object.values(item)) {
        const op = operation as {
          operationId: string;
          security: unknown[];
          "x-minimum-role": string;
          responses: Record<string, unknown>;
          parameters: { in: string; name: string; required: boolean }[];
        };
        ids.push(op.operationId);
        expect(op.responses["401"]).toBeDefined();
        expect(op["x-minimum-role"]).toBeTruthy();
        for (const m of path.matchAll(/\{(\w+)\}/g))
          expect(op.parameters).toContainEqual(
            expect.objectContaining({ in: "path", name: m[1], required: true }),
          );
        if (path !== "/api/health") expect(op.security).toHaveLength(2);
      }
    expect(new Set(ids).size).toBe(ids.length);
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.components.schemas.Answer).toBeDefined();
  });
});

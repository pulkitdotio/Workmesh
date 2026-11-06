import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiProvider } from "@/modules/ai/gemini";
import { geminiPlanOutputSchema } from "@/modules/ai/gemini-schema";
import { mockPlan } from "@/modules/ai/mock";
import { planJsonSchema, parsePlanResponse } from "@/modules/ai/schemas";

afterEach(() => vi.unstubAllGlobals());
type Schema = {
  type?: string | string[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: string[];
  anyOf?: Schema[];
};
function shape(schema: Schema): unknown {
  return {
    types: [
      ...new Set(
        schema.anyOf?.flatMap((value) => [value.type].flat()) ??
          [schema.type].flat(),
      ),
    ].sort(),
    ...(schema.properties
      ? {
          properties: Object.fromEntries(
            Object.entries(schema.properties).map(([name, value]) => [
              name,
              shape(value),
            ]),
          ),
          required: [...(schema.required ?? [])].sort(),
        }
      : {}),
    ...(schema.items ? { items: shape(schema.items) } : {}),
    ...(schema.enum ? { enum: schema.enum } : {}),
  };
}
describe("Gemini grammar and authoritative application schema separation (offline)", () => {
  it("uses only basic documented constructs and retains every plan-v1 field/type/required/enum", () => {
    function visit(node: Record<string, unknown>) {
      expect(
        Object.keys(node).every((key) =>
          ["type", "properties", "required", "items", "enum"].includes(key),
        ),
      ).toBe(true);
      if (node.properties)
        for (const value of Object.values(node.properties))
          visit(value as Record<string, unknown>);
      if (node.items) visit(node.items as Record<string, unknown>);
    }
    const provider = JSON.parse(JSON.stringify(geminiPlanOutputSchema));
    visit(provider);
    expect(shape(provider)).toEqual(shape(planJsonSchema as Schema));
    expect(Buffer.byteLength(JSON.stringify(provider))).toBeLessThan(2000);
    expect(JSON.stringify(planJsonSchema)).toContain('"maxItems":30');
    expect(JSON.stringify(planJsonSchema)).toContain('"maxItems":60');
    expect(JSON.stringify(planJsonSchema)).toContain('"pattern"');
    expect(JSON.stringify(planJsonSchema)).toContain('"$schema"');
  });
  it.each([
    "taskCount",
    "edgeCount",
    "duplicateId",
    "unknownReference",
    "selfEdge",
    "cycle",
    "date",
    "titleLength",
    "descriptionLength",
    "priority",
    "missingField",
    "unknownField",
  ])(
    "rejects %s after the real SDK returns syntactically valid JSON",
    async (mode) => {
      const plan = structuredClone(mockPlan);
      switch (mode) {
        case "taskCount":
          plan.tasks = Array.from({ length: 31 }, (_, i) => ({
            ...plan.tasks[0]!,
            tempId: `t${i}`,
          }));
          plan.dependencies = [];
          break;
        case "edgeCount":
          plan.dependencies = Array.from(
            { length: 61 },
            () => plan.dependencies[0]!,
          );
          break;
        case "duplicateId":
          plan.tasks[1]!.tempId = plan.tasks[0]!.tempId;
          break;
        case "unknownReference":
          plan.dependencies[0]!.dependentTempId = "t_missing";
          break;
        case "selfEdge":
          plan.dependencies[0]!.dependentTempId =
            plan.dependencies[0]!.prerequisiteTempId;
          break;
        case "cycle":
          plan.dependencies.push({
            prerequisiteTempId: "t4",
            dependentTempId: "t1",
          });
          break;
        case "date":
          plan.tasks[0]!.dueAt = "2026-02-30T12:00:00Z";
          break;
        case "titleLength":
          plan.tasks[0]!.title = "x".repeat(201);
          break;
        case "descriptionLength":
          plan.tasks[0]!.description = "x".repeat(4001);
          break;
        case "priority":
          Object.assign(plan.tasks[0]!, { priority: "critical" });
          break;
        case "missingField":
          Reflect.deleteProperty(plan.tasks[0]!, "title");
          break;
        case "unknownField":
          Object.assign(plan, { workspaceId: "forged" });
          break;
      }
      const fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: "STOP",
                content: { parts: [{ text: JSON.stringify(plan) }] },
              },
            ],
          }),
        ),
      );
      vi.stubGlobal("fetch", fetch);
      const report = vi.fn();
      await expect(
        new GeminiProvider(
          "synthetic-unit-key",
          "gemini-3.5-flash-lite",
          undefined,
          report,
        ).generate("Synthetic brief", new AbortController().signal),
      ).rejects.toMatchObject({ code: "AI_INVALID_RESPONSE" });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(
        JSON.parse(String(fetch.mock.calls[0]![1].body)).generationConfig
          .responseJsonSchema,
      ).toEqual(geminiPlanOutputSchema);
      expect(report).toHaveBeenCalledWith(
        expect.objectContaining({
          label: "plan_schema",
          upstreamHttpStatus: 200,
        }),
      );
    },
  );
  it("accepts a valid original plan with nullable dates and optional milestones after strict validation", async () => {
    const plan = structuredClone(mockPlan);
    plan.tasks[0]!.dueAt = "2026-12-01T17:30:00+05:30";
    const fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: JSON.stringify(plan) }] },
            },
          ],
        }),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    expect(
      parsePlanResponse(
        await new GeminiProvider(
          "synthetic-unit-key",
          "gemini-3.5-flash-lite",
        ).generate("Synthetic brief", new AbortController().signal),
      ),
    ).toEqual(plan);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

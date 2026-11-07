import SwaggerParser from "@apidevtools/swagger-parser";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import type { ValidateFunction } from "ajv";
type Api = {
  paths: Record<
    string,
    Record<
      string,
      {
        responses: Record<
          string,
          { content?: Record<string, { schema: object }> }
        >;
      }
    >
  >;
};
// Development harness only; never imported by application routes/browser code.
export async function responseContract() {
  const spec = (await SwaggerParser.dereference("docs/openapi.yaml", {
    resolve: { external: false },
  })) as unknown as Api;
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  const cache = new Map<string, ValidateFunction>();
  let checks = 0;
  return {
    get checks() {
      return checks;
    },
    validate(method: string, path: string, status: number, body: unknown) {
      const clean = path.split("?")[0]!,
        route = Object.keys(spec.paths).find((p) =>
          new RegExp("^" + p.replace(/\{[^}]+\}/g, "[^/]+") + "$").test(clean),
        );
      if (!route) throw new Error("Undocumented demo route.");
      const operation = spec.paths[route]![method.toLowerCase()],
        schema =
          operation?.responses[String(status)]?.content?.["application/json"]
            ?.schema;
      if (!schema) throw new Error("Undocumented demo response status.");
      const key = method + route + status;
      let validate = cache.get(key);
      if (!validate) {
        validate = ajv.compile(schema);
        cache.set(key, validate);
      }
      if (!validate(body))
        throw new Error(
          `OpenAPI response mismatch at ${method} ${route}: ${validate.errors?.map((e) => e.instancePath + " " + e.keyword).join(", ")}`,
        );
      checks++;
    },
  };
}

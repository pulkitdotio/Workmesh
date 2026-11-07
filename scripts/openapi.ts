import { readFile, writeFile } from "node:fs/promises";
import YAML from "yaml";
import prettier from "prettier";
import SwaggerParser from "@apidevtools/swagger-parser";
import {
  buildOpenAPI,
  implementedOperations,
  documentedOperations,
} from "./lib/openapi";
async function main() {
  const spec = buildOpenAPI(),
    actual = implementedOperations(),
    documented = documentedOperations(spec);
  if (JSON.stringify(actual) !== JSON.stringify(documented))
    throw new Error(
      "OpenAPI route/method coverage differs from implemented route handlers.",
    );
  // Ordinary YAML clients enforce alias-expansion limits. Repeated in-memory
  // schema objects must not turn a valid contract into an unimportable file.
  const source = await prettier.format(
    YAML.stringify(spec, { aliasDuplicateObjects: false }),
    {
      parser: "yaml",
    },
  );
  if (process.argv.includes("--write"))
    await writeFile("docs/openapi.yaml", source);
  else if ((await readFile("docs/openapi.yaml", "utf8")) !== source)
    throw new Error("OpenAPI is stale; run npm run api:generate.");
  await SwaggerParser.validate("docs/openapi.yaml", {
    resolve: { external: false },
  });
  console.log(
    `PASS OpenAPI 3.1 syntax/schema/local references; ${Object.keys(spec.paths).length} paths / ${actual.length} implemented operations covered exactly; source-derived request schemas current. No service credentials/network API needed.`,
  );
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "OpenAPI verification failed.",
  );
  process.exitCode = 1;
});

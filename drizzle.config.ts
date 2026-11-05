import { defineConfig } from "drizzle-kit";

// Generation is offline. Application never loads this config or migration credentials.
// Use the guarded db:migrate runner to apply reviewed files; no push command exists.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  schemaFilter: ["public"],
  strict: true,
  verbose: false,
});

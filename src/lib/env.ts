import "server-only";
import { z } from "zod";

type Environment = Readonly<Record<string, string | undefined>>;

export class EnvironmentError extends Error {
  constructor() {
    super("Required service configuration is missing or invalid.");
    this.name = "EnvironmentError";
  }
}

function parseConfig<T extends z.ZodType>(
  schema: T,
  input: unknown,
): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new EnvironmentError();
  return result.data;
}

// No validation at module import and no external clients or network operations.
export function getSupabaseConfig(env: Environment = process.env) {
  return parseConfig(
    z.object({
      url: z.url({ protocol: /^https?$/ }),
      publishableKey: z.string().trim().min(1),
    }),
    {
      url: env.NEXT_PUBLIC_SUPABASE_URL,
      publishableKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
  );
}

export function getDatabaseConfig(env: Environment = process.env) {
  return parseConfig(
    z.object({ url: z.url({ protocol: /^postgres(ql)?$/ }) }),
    { url: env.DATABASE_URL },
  );
}

export function getAiConfig(env: Environment = process.env) {
  const provider = parseConfig(
    z.enum(["mock", "gemini"]),
    env.AI_PROVIDER ?? "mock",
  );
  if (provider === "mock") return { provider } as const;

  return parseConfig(
    z.object({
      provider: z.literal("gemini"),
      apiKey: z.string().trim().min(1),
      model: z
        .string()
        .trim()
        .min(1)
        .max(120)
        .regex(/^[a-z0-9][a-z0-9._-]*$/)
        .refine(
          (model) => model !== "choose_verified_free_tier_generation_model",
        ),
      embeddingModel: z.literal("gemini-embedding-001"),
      embeddingDimensions: z.literal(768),
    }),
    {
      provider,
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      embeddingModel: env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001",
      embeddingDimensions: Number(env.GEMINI_EMBEDDING_DIMENSIONS ?? 768),
    },
  );
}

export function getEmbeddingConfig(env: Environment = process.env) {
  const provider = parseConfig(
    z.enum(["mock", "gemini"]),
    env.EMBEDDING_PROVIDER ?? "mock",
  );
  if (provider === "mock") return { provider } as const;
  return parseConfig(
    z.object({
      provider: z.literal("gemini"),
      apiKey: z.string().trim().min(1),
      model: z.literal("gemini-embedding-001"),
      dimensions: z.literal(768),
    }),
    {
      provider,
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001",
      dimensions: Number(env.GEMINI_EMBEDDING_DIMENSIONS ?? 768),
    },
  );
}

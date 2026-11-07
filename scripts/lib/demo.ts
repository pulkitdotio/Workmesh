import nextEnv from "@next/env";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { z } from "zod";
import { loadTestEnvironment } from "./test-env";
import { liveIdentities } from "./live-identities";
import { responseContract } from "./api-contract";
nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
loadTestEnvironment();
export class DemoError extends Error {}
export function check(value: unknown, message: string): asserts value {
  if (!value) throw new DemoError(message);
}
export const DEMO_BRIEF =
  "Phase7 Demo Fixture v1: We need a synthetic onboarding launch: authentication API first, frontend integration next, QA after integration, then release review. Keep the dependency chain explicit. This is mock portfolio data.";
export const DEMO_BODY =
  "Synthetic onboarding QA starts only after authentication integration and checklist review. The current readiness owner must review the integration checklist before QA.";
export const REVISED_BODY =
  "Synthetic onboarding QA now requires authentication integration plus an accessibility review. The revised readiness checklist must be completed before QA.";
export const DEMO_QUERY = "What must be completed before onboarding QA?";
export const manifestPath = ".local/demo-fixtures.json";
const fixtureSchema = z.strictObject({
  version: z.literal(1),
  projectUrl: z.url(),
  userA: z.uuid(),
  userB: z.uuid(),
  workspaceA: z.uuid().optional(),
  workspaceC: z.uuid().optional(),
  proposalId: z.uuid().optional(),
  projectId: z.uuid().optional(),
  taskIds: z.record(z.string(), z.uuid()).optional(),
  dependencyIds: z.array(z.uuid()).optional(),
  documentA: z.uuid().optional(),
  documentC: z.uuid().optional(),
  preApprovalVerified: z.boolean().optional(),
  pendingInvitationId: z.uuid().optional(),
  seededAt: z.string().optional(),
});
export type DemoFixture = z.infer<typeof fixtureSchema>;
export async function readManifest(): Promise<DemoFixture | undefined> {
  try {
    return fixtureSchema.parse(
      JSON.parse(await readFile(manifestPath, "utf8")),
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    )
      return;
    throw new DemoError(
      "Demo manifest is invalid; refusing to overwrite unknown fixture references.",
    );
  }
}
export async function saveManifest(value: DemoFixture) {
  await mkdir(".local", { recursive: true });
  await writeFile(
    manifestPath + ".tmp",
    JSON.stringify(fixtureSchema.parse(value), null, 2) + "\n",
    { mode: 0o600 },
  );
  await rename(manifestPath + ".tmp", manifestPath);
}
export async function demoClient(mockOnly = true) {
  const contract = await responseContract();
  const base = new URL(process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000");
  check(
    base.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname) &&
      !base.username &&
      !base.password,
    "Demo requires loopback HTTP.",
  );
  const [a, b] = await liveIdentities();
  check(a && b, "Require the two existing synthetic Auth identities.");
  const measurements: { method: string; path: string; milliseconds: number }[] =
    [];
  async function request<T = Record<string, unknown>>(
    path: string,
    token: string | undefined,
    method = "GET",
    body?: object,
    expected: number | number[] = 200,
    code?: string,
    extraHeaders: Record<string, string> = {},
  ) {
    const start = performance.now(),
      response = await fetch(new URL(path, base), {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { "content-type": "application/json" } : {}),
          ...(mockOnly ? { "x-ai-require-mock": "true" } : {}),
          ...extraHeaders,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: "error",
        signal: AbortSignal.timeout(75000),
      });
    const value = (await response.json()) as {
      data: T;
      pagination?: { limit: number; nextCursor: string | null };
      error?: { code: string };
    };
    measurements.push({
      method,
      path: path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ":id"),
      milliseconds: performance.now() - start,
    });
    check(
      (Array.isArray(expected) ? expected : [expected]).includes(
        response.status,
      ),
      `Demo HTTP ${response.status} on ${method} ${path}`,
    );
    if (code)
      check(value.error?.code === code, "Unexpected safe API error code.");
    try {
      contract.validate(method, path, response.status, value);
    } catch (error) {
      throw new DemoError(
        error instanceof Error
          ? error.message
          : "OpenAPI response contract failed.",
      );
    }
    check(
      response.headers.get("cache-control") === "private, no-store",
      "Authenticated demo response must be private/no-store.",
    );
    return { ...value, status: response.status };
  }
  async function list<T>(path: string, token: string) {
    const rows: T[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 20; page++) {
      const result: {
        data: T[];
        pagination?: { limit: number; nextCursor: string | null };
        status: number;
      } = await request<T[]>(
        `${path}${path.includes("?") ? "&" : "?"}limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        token,
      );
      rows.push(...result.data);
      cursor = result.pagination?.nextCursor ?? null;
      if (!cursor) return rows;
    }
    throw new DemoError(
      "Demo discovery exceeded its bounded pagination budget.",
    );
  }
  const fixture = await readManifest();
  if (fixture)
    check(
      fixture.projectUrl === process.env.NEXT_PUBLIC_SUPABASE_URL &&
        fixture.userA === a.id &&
        fixture.userB === b.id,
      "Fixture target/identities differ; refusing cross-project fixture reuse.",
    );
  return { a, b, base, request, list, measurements, fixture, contract };
}
export function reportFailure(error: unknown) {
  console.error(
    error instanceof DemoError
      ? error.message
      : "Demo failed; private Auth/provider/database details were suppressed.",
  );
  process.exitCode = 1;
}
export function distribution(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  check(sorted.length > 0, "No benchmark samples.");
  return {
    samples: sorted.length,
    min: sorted[0],
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    max: sorted.at(-1),
  };
}

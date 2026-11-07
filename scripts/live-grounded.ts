import { access, writeFile } from "node:fs/promises";
import {
  demoClient,
  check,
  DemoError,
  DEMO_QUERY,
  DEMO_BODY,
  REVISED_BODY,
  reportFailure,
} from "./lib/demo";
import type { GroundedService } from "../src/modules/grounded/service";
type Summary = Awaited<ReturnType<GroundedService["summary"]>>;
type Answer = Awaited<ReturnType<GroundedService["ask"]>>;
async function main() {
  check(
    process.env.AI_PROVIDER === "gemini" &&
      process.env.GEMINI_FREE_TIER_CONFIRMED === "true",
    "Explicit Gemini/Free acknowledgement is required for this separately authorized smoke.",
  );
  const path = ".local/phase7-gemini-result.json";
  let exists = true;
  try {
    await access(path);
  } catch {
    exists = false;
  }
  check(
    !exists,
    "A Phase7 real smoke checkpoint already exists. Refusing an automatic repeat.",
  );
  const client = await demoClient(false),
    { fixture: f, a, request } = client;
  check(
    f?.workspaceA && f.projectId && f.documentA,
    "Use the existing mock-seeded synthetic demo.",
  );
  const w = `/api/workspaces/${f.workspaceA}`,
    p = `${w}/projects/${f.projectId}`;
  const doc = (
    await request<{ body: string }>(`${w}/documents/${f.documentA}`, a.token)
  ).data;
  check(
    [DEMO_BODY, REVISED_BODY].includes(doc.body),
    "Only the known synthetic document may be used for live generation.",
  );
  let summaryRequests = 0,
    answerRequests = 0;
  async function record(extra: object) {
    await writeFile(
      path,
      JSON.stringify(
        {
          verifiedAt: new Date().toISOString(),
          summaryRequests,
          answerRequests,
          generationModel: process.env.GEMINI_MODEL,
          retrievalProvider: "mock",
          ...extra,
        },
        null,
        2,
      ) + "\n",
      { mode: 0o600 },
    );
  }
  await record({ passed: false, stage: "prepared" });
  summaryRequests = 1;
  await record({ passed: false, stage: "summary_requested" });
  const summary = await request<Summary>(
    `${p}/ai-summary`,
    a.token,
    "POST",
    {},
    [200, 429, 502, 503, 504],
  );
  const summaryVerified =
    summary.status === 200 &&
    summary.data.provider === "gemini" &&
    summary.data.mode === "grounded" &&
    summary.data.facts.length > 0;
  await record({
    passed: false,
    stage: "summary_complete",
    summaryHttpStatus: summary.status,
    summaryVerified,
    summaryProvider: summary.data?.provider ?? null,
    summaryError: summary.error?.code ?? summary.data?.fallbackCode ?? null,
  });
  answerRequests = 1;
  await record({
    passed: false,
    stage: "answer_requested",
    summaryVerified,
    summaryHttpStatus: summary.status,
  });
  const answer = await request<Answer>(
    `${w}/ai/ask`,
    a.token,
    "POST",
    { query: DEMO_QUERY, limit: 3 },
    [200, 429, 502, 503, 504],
  );
  const answerVerified =
    answer.status === 200 &&
    answer.data.provider === "gemini" &&
    answer.data.hasEvidence &&
    answer.data.citations.length > 0 &&
    answer.data.citations.every(
      (c) => c.documentId === f.documentA && doc.body.includes(c.excerpt),
    );
  await record({
    passed: summaryVerified && answerVerified,
    stage: "complete",
    summaryVerified,
    summaryHttpStatus: summary.status,
    summaryProvider: summary.data?.provider ?? null,
    summaryFactCount: summary.data?.facts?.length ?? 0,
    summaryError: summary.error?.code ?? summary.data?.fallbackCode ?? null,
    answerVerified,
    answerHttpStatus: answer.status,
    answerError: answer.error?.code ?? null,
    citationCount: answer.data?.citations?.length ?? 0,
    grounding: "validated-extractive",
    httpChecks: client.measurements.length,
    openApiResponsesValidated: client.contract.checks,
    workMutations: 0,
    retries: 0,
  });
  console.log(
    JSON.stringify({
      passed: summaryVerified && answerVerified,
      summaryVerified,
      answerVerified,
      summaryRequests,
      answerRequests,
      syntheticOnly: true,
      retries: 0,
      modelSwitches: 0,
      billingChanges: 0,
    }),
  );
  if (!summaryVerified || !answerVerified) process.exitCode = 2;
}
main().catch((error) =>
  reportFailure(error instanceof DemoError ? error : undefined),
);

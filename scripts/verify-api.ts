import { writeFile } from "node:fs/promises";
import { demoClient, check, reportFailure, DEMO_QUERY } from "./lib/demo";
async function main() {
  const client = await demoClient(),
    { a, b, fixture: f, request } = client;
  check(
    f?.workspaceA && f.projectId && f.taskIds && f.proposalId && f.documentA,
    "Seed demo fixtures first.",
  );
  const w = `/api/workspaces/${f.workspaceA}`,
    p = `${w}/projects/${f.projectId}`;
  for (const path of [
    "/api/me",
    "/api/workspaces",
    w,
    `${w}/members`,
    `${w}/invitations`,
    `${w}/projects`,
    p,
    `${p}/tasks`,
    `${p}/tasks/${f.taskIds.t1}`,
    `${p}/tasks/${f.taskIds.t1}/comments`,
    `${p}/dependencies`,
    `${p}/risks`,
    `${w}/audit-events`,
    `${w}/ai/plan-proposals`,
    `${w}/ai/plan-proposals/${f.proposalId}`,
    `${w}/documents`,
    `${w}/documents/${f.documentA}`,
  ])
    await request(path, a.token);
  await request(`${p}/ai-summary`, b.token, "POST", {});
  await request(`${w}/ai/ask`, b.token, "POST", { query: DEMO_QUERY });
  await request(`${w}/search`, a.token, "POST", { query: DEMO_QUERY });
  await request(
    `${w}/ai/ask`,
    undefined,
    "POST",
    { query: DEMO_QUERY },
    401,
    "UNAUTHENTICATED",
  );
  const result = {
    passed: true,
    verifiedAt: new Date().toISOString(),
    httpChecks: client.measurements.length,
    actualResponsesValidated: client.contract.checks,
    openapi: "3.1.0",
    scope:
      "Read paths plus two bounded mock generations/search and safe authentication error; no real Gemini.",
    geminiRequests: 0,
  };
  await writeFile(
    ".local/phase7-api-contract-result.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result));
}
main().catch(reportFailure);

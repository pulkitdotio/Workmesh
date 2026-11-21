import { open, readFile, unlink, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import {
  demoClient,
  check,
  DemoError,
  DEMO_BRIEF,
  DEMO_BODY,
  manifestPath,
  saveManifest,
  reportFailure,
  type DemoFixture,
} from "./lib/demo";
async function main() {
  check(
    process.argv.includes("--apply"),
    "Read-only by default. Use npm run demo:seed -- --apply to acknowledge labeled fixture writes in the existing development project.",
  );
  execFileSync(
    "git",
    [
      "-c",
      `safe.directory=${process.cwd().replaceAll("\\", "/")}`,
      "check-ignore",
      manifestPath,
      ".env.local",
      ".env.test.local",
    ],
    { stdio: "ignore" },
  );
  await mkdir(".local", { recursive: true });
  const lockPath = ".local/demo-seed.lock";
  try {
    const previous = JSON.parse(await readFile(lockPath, "utf8")) as {
      pid: number;
    };
    let alive = true;
    try {
      process.kill(previous.pid, 0);
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ESRCH"
      )
        alive = false;
    }
    check(
      !alive,
      "A demo seed is already running; no duplicate writes attempted.",
    );
    await unlink(lockPath);
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ))
      throw error;
  }
  const lock = await open(lockPath, "wx", 0o600);
  await lock.writeFile(
    JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() }),
  );
  try {
    const client = await demoClient(),
      { a, b, request, list } = client;
    const fixture: DemoFixture = client.fixture ?? {
      version: 1,
      projectUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
      userA: a.id,
      userB: b.id,
    };
    await saveManifest(fixture);
    async function workspace(label: string, token: string, known?: string) {
      const name = "Workmesh " + label;
      // Preserve fixture ownership checks and reuse existing demo workspaces.
      const fixtureNames = [name, "AI Work OS " + label];
      if (known) {
        const row = (
          await request<{ id: string; name: string }>(
            `/api/workspaces/${known}`,
            token,
          )
        ).data;
        check(
          fixtureNames.includes(row.name),
          "Fixture workspace was renamed; refusing to modify unknown content.",
        );
        return row.id;
      }
      const matches = (
        await list<{ id: string; name: string; role: string }>(
          "/api/workspaces",
          token,
        )
      ).filter((w) => fixtureNames.includes(w.name) && w.role === "owner");
      check(
        matches.length <= 1,
        "Duplicate fixture workspace names; refusing ambiguous reuse.",
      );
      return (
        matches[0]?.id ??
        (
          await request<{ id: string }>(
            "/api/workspaces",
            token,
            "POST",
            { name },
            201,
          )
        ).data.id
      );
    }
    fixture.workspaceA = await workspace(
      "Phase7 Demo Alpha v1",
      a.token,
      fixture.workspaceA,
    );
    await saveManifest(fixture);
    fixture.workspaceC = await workspace(
      "Phase7 Demo Foreign v1",
      b.token,
      fixture.workspaceC,
    );
    await saveManifest(fixture);
    const w = `/api/workspaces/${fixture.workspaceA}`,
      c = `/api/workspaces/${fixture.workspaceC}`;
    const members = await list<{ userId: string; role: string }>(
      `${w}/members`,
      a.token,
    );
    if (!members.some((m) => m.userId === b.id)) {
      if (fixture.pendingInvitationId)
        await request(
          `${w}/invitations/${fixture.pendingInvitationId}`,
          a.token,
          "DELETE",
        );
      const invite = (
        await request<{ id: string; token: string }>(
          `${w}/invitations`,
          a.token,
          "POST",
          { role: "viewer" },
          201,
        )
      ).data;
      fixture.pendingInvitationId = invite.id;
      await saveManifest(fixture);
      await request("/api/invitations/accept", b.token, "POST", {
        token: invite.token,
      });
      delete fixture.pendingInvitationId;
      await saveManifest(fixture);
    } else
      check(
        members.find((m) => m.userId === b.id)?.role === "viewer",
        "Demo member role was changed; refusing to override it.",
      );
    type Proposal = {
      id: string;
      brief: string;
      status: string;
      provider: string;
    };
    let proposal: Proposal | undefined;
    if (fixture.proposalId)
      proposal = (
        await request<Proposal>(
          `${w}/ai/plan-proposals/${fixture.proposalId}`,
          a.token,
        )
      ).data;
    else
      for (const row of await list<{ id: string }>(
        `${w}/ai/plan-proposals`,
        a.token,
      )) {
        const detail = (
          await request<Proposal>(`${w}/ai/plan-proposals/${row.id}`, a.token)
        ).data;
        if (detail.brief === DEMO_BRIEF) {
          check(!proposal, "Ambiguous demo proposals.");
          proposal = detail;
        }
      }
    if (!proposal)
      proposal = (
        await request<Proposal>(
          `${w}/ai/plan-proposals`,
          a.token,
          "POST",
          { brief: DEMO_BRIEF },
          201,
        )
      ).data;
    check(
      proposal.brief === DEMO_BRIEF && proposal.provider === "mock",
      "Demo requires the labeled mock proposal.",
    );
    fixture.proposalId = proposal.id;
    await saveManifest(fixture);
    if (proposal.status === "pending") {
      check(
        (await list(`${w}/projects`, a.token)).length === 0,
        "Work existed before demo approval.",
      );
      fixture.preApprovalVerified = true;
      await saveManifest(fixture);
    }
    check(
      fixture.preApprovalVerified,
      "Missing pre-approval zero-work evidence; refusing to invent a historical check.",
    );
    type Approval = {
      alreadyApplied: boolean;
      resources: {
        projectId: string;
        taskIds: Record<string, string>;
        dependencyIds: string[];
      };
    };
    const applied = (
      await request<Approval>(
        `${w}/ai/plan-proposals/${proposal.id}/approve`,
        a.token,
        "POST",
        {},
      )
    ).data;
    const repeat = (
      await request<Approval>(
        `${w}/ai/plan-proposals/${proposal.id}/approve`,
        a.token,
        "POST",
        {},
      )
    ).data;
    check(
      repeat.alreadyApplied &&
        JSON.stringify(repeat.resources) === JSON.stringify(applied.resources),
      "Approval was not idempotent.",
    );
    Object.assign(fixture, applied.resources);
    await saveManifest(fixture);
    check(fixture.taskIds?.t1, "Expected deterministic mock task IDs.");
    await request(
      `${w}/projects/${fixture.projectId}/tasks/${fixture.taskIds.t1}`,
      a.token,
      "PATCH",
      { status: "blocked", dueAt: "2020-01-01T00:00:00.000Z" },
    );
    async function document(
      root: string,
      token: string,
      title: string,
      body: string,
      known?: string,
      projectId: string | null = null,
    ) {
      if (known) {
        const doc = (
          await request<{
            id: string;
            title: string;
            projectId: string | null;
          }>(`${root}/documents/${known}`, token)
        ).data;
        check(
          doc.title === title && doc.projectId === projectId,
          "Fixture document identity/project was changed.",
        );
        return doc.id;
      }
      const matches = (
        await list<{ id: string; title: string }>(`${root}/documents`, token)
      ).filter((d) => d.title === title);
      check(matches.length <= 1, "Ambiguous fixture documents.");
      return (
        matches[0]?.id ??
        (
          await request<{ id: string }>(
            `${root}/documents`,
            token,
            "POST",
            { title, body, projectId },
            201,
          )
        ).data.id
      );
    }
    fixture.documentA = await document(
      w,
      a.token,
      "Phase7 demo onboarding evidence",
      DEMO_BODY,
      fixture.documentA,
      fixture.projectId,
    );
    await saveManifest(fixture);
    fixture.documentC = await document(
      c,
      b.token,
      "Phase7 FOREIGN workspace evidence",
      "Foreign synthetic onboarding QA requires FOREIGN_ONLY_REVIEW. This document belongs only to Workspace C.",
      fixture.documentC,
    );
    await saveManifest(fixture);
    for (const [root, token, id] of [
      [w, a.token, fixture.documentA],
      [c, b.token, fixture.documentC],
    ] as const) {
      const indexed = (
        await request<{ provider: string }>(
          `${root}/documents/${id}/reindex`,
          token,
          "POST",
          {},
        )
      ).data;
      check(indexed.provider === "mock", "Demo index must be explicitly mock.");
    }
    fixture.seededAt = new Date().toISOString();
    await saveManifest(fixture);
    console.log(
      JSON.stringify({
        passed: true,
        workflow: "mock-only idempotent fixture seed",
        httpChecks: client.measurements.length,
        preApprovalZeroWorkVerified: true,
        approvalExactlyOnce: true,
        fixtureManifest: manifestPath,
        geminiRequests: 0,
      }),
    );
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}
main().catch((error) =>
  reportFailure(error instanceof DemoError ? error : undefined),
);

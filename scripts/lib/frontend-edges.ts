import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  expect as baseExpect,
  type Page as BrowserPage,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { captureCopy } from "./frontend-copy";
import { z } from "zod";
import type {
  Page,
  Task,
  Project,
  Document,
} from "../../src/frontend/api/types";
import { loadTestEnvironment } from "./test-env";
import type { BrowserRequest } from "./frontend-work";
import { verifyGraphGestures } from "./frontend-graph-browser";
const expect = baseExpect.configure({ timeout: 15000 });

export async function verifyEdges({
  p,
  base,
  workspaceId,
  projectId,
  request,
  reauthenticate,
  touchPage,
  checks,
  checkpoint,
  dir,
}: {
  p: BrowserPage;
  base: string;
  workspaceId: string;
  projectId: string;
  request: BrowserRequest;
  reauthenticate: (page: BrowserPage, destination: string) => Promise<void>;
  touchPage: () => Promise<{ page: BrowserPage; close: () => Promise<void> }>;
  checks: string[];
  checkpoint: (value: string) => void;
  dir: string;
}) {
  const root = `${base}/app/w/${workspaceId}`;
  const projectRoot = `${root}/projects/${projectId}`;
  const api = `/api/workspaces/${workspaceId}/projects/${projectId}`;
  async function capture(name: string) {
    await expect(p.locator(".aw-loading")).toHaveCount(0);
    await p.waitForLoadState("networkidle");
    await p.evaluate(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      return document.fonts.ready;
    });
    await p.addStyleTag({ content: "nextjs-portal{display:none}" });
    await p.screenshot({ path: `${dir}/${name}.png` });
    await captureCopy(p, dir, name);
  }
  async function audit() {
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      result.violations.map((item) => item.id),
      [],
    );
  }
  checkpoint("real task cursor pagination");
  const baseline = await request<Page<Task>>(api + "/tasks?limit=50");
  assert.equal(baseline.pagination.nextCursor, null);
  const created: Task[] = [];
  try {
    for (let index = 0; index < 21; index++)
      created.push(
        (
          await request<{ data: Task }>(api + "/tasks", "POST", {
            title: `Phase 9B pagination fixture ${index + 1}`,
            description: "Marked temporary browser pagination fixture",
            status: "todo",
            priority: "low",
            dueAt: null,
            assigneeId: null,
          })
        ).data,
      );
    await p.goto(projectRoot + "/tasks");
    await expect(p.locator(".aw-desktop-table tbody tr")).toHaveCount(20);
    await p.getByRole("button", { name: "Load more", exact: true }).click();
    await expect(p.locator(".aw-desktop-table tbody tr")).toHaveCount(
      baseline.data.length + created.length,
    );
    const hrefs = await p
      .locator(".aw-desktop-table tbody a")
      .evaluateAll((elements) =>
        elements.map((element) => (element as HTMLAnchorElement).href),
      );
    assert.equal(new Set(hrefs).size, hrefs.length);
    checks.push(
      "Real task cursor pagination loads a second stored page without duplicate rows",
    );
  } finally {
    for (const task of created)
      await request(api + `/tasks/${task.id}`, "DELETE");
  }
  checkpoint("injected network loss recovery");
  await p.route(
    (url) => url.pathname === new URL(base + api + "/tasks").pathname,
    (route) => route.abort("failed"),
    { times: 1 },
  );
  await p.goto(projectRoot + "/tasks");
  await expect(
    p.locator(".aw-error").filter({ hasText: "Connection interrupted" }),
  ).toBeVisible();
  await capture("tasks-network-error");
  await p.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(p.locator(".aw-desktop-table tbody tr")).toHaveCount(
    baseline.data.length,
  );
  checks.push(
    "Explicit browser network-fault injection displays recovery and a real retry restores data; this is separate from live service success",
  );
  checkpoint("concurrent document draft preservation");
  let documentId: string | undefined;
  try {
    const fixture = z
      .object({ workspaceId: z.uuid(), documentId: z.uuid().optional() })
      .parse(
        JSON.parse(await readFile(dir + "/intelligence-fixtures.json", "utf8")),
      );
    assert.equal(fixture.workspaceId, workspaceId);
    documentId = fixture.documentId;
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw error;
  }
  if (documentId) {
    const original = (
      await request<{ data: Document }>(
        `/api/workspaces/${workspaceId}/documents/${documentId}`,
      )
    ).data;
    await p.goto(root + `/knowledge/documents/${documentId}`);
    await p.getByRole("button", { name: "Edit document", exact: true }).click();
    const draft = original.body + "\n\nRetained local draft.";
    await p.getByLabel("Document content", { exact: true }).fill(draft);
    const updated = (
      await request<{ data: Document }>(
        `/api/workspaces/${workspaceId}/documents/${documentId}`,
        "PATCH",
        { body: original.body + "\n\nConcurrent browser conflict fixture." },
      )
    ).data;
    await p.getByRole("button", { name: "Save document", exact: true }).click();
    await expect(
      p.getByText(
        "This document changed while you were editing. Your draft is retained.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(p.getByLabel("Document content", { exact: true })).toHaveValue(
      draft,
    );
    await expect(
      p.getByRole("button", { name: "Save document", exact: true }),
    ).toBeDisabled();
    assert.equal(
      (
        await request<{ data: Document }>(
          `/api/workspaces/${workspaceId}/documents/${documentId}`,
        )
      ).data.body,
      updated.body,
    );
    await capture("document-retained-draft");
    await p
      .getByRole("button", { name: "Load current values", exact: true })
      .click();
    await expect(p.getByLabel("Document content", { exact: true })).toHaveValue(
      updated.body,
    );
    await p.getByLabel("Document content", { exact: true }).fill(original.body);
    await p.getByRole("button", { name: "Save document", exact: true }).click();
    await expect(
      p.getByRole("button", { name: "Index document", exact: true }),
    ).toBeVisible();
    await p
      .getByRole("button", { name: "Index document", exact: true })
      .click();
    await expect(
      p.getByRole("button", { name: "Reindex document", exact: true }),
    ).toBeVisible();
    checks.push(
      "Preflight detects a real concurrent document edit without overwriting it, preserves the local draft, requires reconciliation and manually restores a current index",
    );
    await p.goto(root + "/knowledge/ask");
    await p
      .getByLabel("Your question", { exact: true })
      .fill(
        "What must the release owner receive before publishing the workspace flow?",
      );
    await p.getByRole("button", { name: "Ask knowledge", exact: true }).click();
    await expect(
      p.getByRole("heading", { name: "Grounded answer", exact: true }),
    ).toBeVisible();
    await capture("knowledge-answer-current-desktop");
    await p.getByRole("button", { name: "View source 1", exact: true }).click();
    await expect(p.getByText("Current source", { exact: true })).toBeVisible();
    await capture("knowledge-source-current-desktop");
    await p.keyboard.press("Escape");
  }
  checkpoint("responsive and long-content stress");
  const originalProject = (await request<{ data: Project }>(api)).data;
  const longName = "Long project name " + "W".repeat(140);
  assert.ok(longName.length <= 160);
  try {
    await request(api, "PATCH", { name: longName });
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
      [1024, 768],
      [768, 1024],
      [390, 844],
      [360, 800],
      [320, 800],
    ]) {
      await p.setViewportSize({ width: width!, height: height! });
      await p.goto(projectRoot + "/tasks");
      await expect(
        p.getByRole("heading", { name: longName, exact: true }),
      ).toBeVisible();
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await audit();
      if (width! <= 700) {
        const heading = p.getByRole("heading", { name: longName, exact: true });
        const compactHeight = (await heading.boundingBox())!.height;
        assert.ok(compactHeight <= 110);
        await p
          .getByRole("button", { name: "Show full name", exact: true })
          .click();
        assert.ok((await heading.boundingBox())!.height > compactHeight);
        await p.getByRole("button", { name: "Show less", exact: true }).click();
        await expect(p.getByLabel("Project view", { exact: true })).toHaveValue(
          "tasks",
        );
      }
      if ([1280, 1024, 768, 360, 320].includes(width!))
        await capture(`long-project-${width}`);
    }
  } finally {
    const current = (await request<{ data: Project }>(api)).data;
    if (current.name === longName)
      await request(api, "PATCH", { name: originalProject.name });
  }
  await p.setViewportSize({ width: 1440, height: 1000 });
  await p.goto(root);
  await p
    .getByRole("button", { name: "Collapse sidebar", exact: true })
    .click();
  await audit();
  await capture("sidebar-complete-collapsed");
  await p.getByRole("button", { name: "Expand sidebar", exact: true }).click();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.goto(projectRoot + "/board");
  assert.equal(
    await p
      .locator(".aw-button")
      .first()
      .evaluate((element) => getComputedStyle(element).transitionDuration),
    "0s",
  );
  await p.emulateMedia({ reducedMotion: "no-preference" });
  const reflow = await p.context().newCDPSession(p);
  try {
    await reflow.send("Emulation.setDeviceMetricsOverride", {
      width: 720,
      height: 450,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await p.goto(projectRoot + "/tasks");
    await expect(
      p.getByRole("button", { name: "Open navigation", exact: true }),
    ).toBeVisible();
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await audit();
    await capture("reflow-200-percent-equivalent");
  } finally {
    await reflow.send("Emulation.clearDeviceMetricsOverride");
    await reflow.detach();
    await p.setViewportSize({ width: 1440, height: 1000 });
  }
  checks.push(
    "Long real project title reflows at 1440/1280/1024/768/390/360/320px; 720 CSS px at 2x scale emulates 200% desktop reflow, collapsed navigation passes axe and reduced motion preserves controls",
  );
  checkpoint("graph mouse and touch gestures");
  await verifyGraphGestures({
    p,
    url: projectRoot + "/dependencies",
    touchPage,
    checks,
    dir,
  });
  checkpoint("genuine expired-session AI recovery");
  loadTestEnvironment();
  const token = process.env.TEST_EXPIRED_ACCESS_TOKEN;
  assert.ok(token, "Genuine expiry fixture required");
  const provenance = z
    .object({
      hash: z.string(),
      project: z.string(),
      expiresAt: z.number(),
      verifiedAt: z.string(),
    })
    .parse(JSON.parse(await readFile(".local/auth-expiry.json", "utf8")));
  assert.equal(
    createHash("sha256").update(token).digest("hex"),
    provenance.hash,
  );
  assert.equal(
    provenance.project,
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname,
  );
  assert.ok(Date.now() > provenance.expiresAt * 1000 + 2000);
  await p.goto(root + "/knowledge/ask");
  await p
    .getByLabel("Your question", { exact: true })
    .fill("Which release condition is required?");
  let calls = 0;
  const observe = (req: import("@playwright/test").Request) => {
    if (req.url().endsWith("/ai/ask") && req.method() === "POST") calls++;
  };
  p.on("request", observe);
  await p.route(
    (url) => url.pathname === `/api/workspaces/${workspaceId}/ai/ask`,
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.continue({
        headers: {
          ...route.request().headers(),
          authorization: `Bearer ${token}`,
          "x-ai-require-mock": "true",
        },
      });
    },
    { times: 1 },
  );
  const response = p.waitForResponse(
    (response) =>
      response.url().endsWith("/ai/ask") &&
      response.request().method() === "POST",
  );
  await p.getByRole("button", { name: "Ask knowledge", exact: true }).click();
  await expect(
    p.getByText("Retrieving evidence and checking the answer…", {
      exact: true,
    }),
  ).toBeVisible();
  const expired = await response;
  assert.equal(expired.status(), 401);
  await expect(
    p.getByRole("heading", { name: "Your session has expired", exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole("heading", { name: "Grounded answer", exact: true }),
  ).toHaveCount(0);
  await capture("session-expired-ai");
  await p.getByRole("link", { name: "Sign in again", exact: true }).click();
  await reauthenticate(p, root + "/knowledge/ask");
  await expect(p.getByLabel("Your question", { exact: true })).toHaveValue("");
  assert.equal(calls, 1);
  p.off("request", observe);
  checks.push(
    "During a visibly pending AI request, the real API rejects the unchanged naturally expired fixture; private UI clears, reauthentication returns safely and no AI action is replayed",
  );
  await p.goto(root);
}

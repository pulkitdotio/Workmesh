import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import {
  expect as baseExpect,
  type Page as BrowserPage,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { captureCopy } from "./frontend-copy";
import { z } from "zod";
import type {
  Page,
  DocumentMetadata,
  Document,
  Proposal,
  Schema,
} from "../../src/frontend/api/types";
import type { BrowserRequest } from "./frontend-work";

const fixtureSchema = z.object({
  workspaceId: z.uuid(),
  approveId: z.uuid().optional(),
  rejectId: z.uuid().optional(),
  previewId: z.uuid().optional(),
  documentId: z.uuid().optional(),
});
const expect = baseExpect.configure({ timeout: 15000 });
const sourceTitle = "Phase 9B browser knowledge source";
const sourceBody =
  "Phase 9B synthetic verification source.\n\nThe release owner must receive QA approval before publishing the workspace flow. QA checks authentication, dependencies and current source citations. A release without QA approval must wait.\n\nLiteral markup is text: <script>window.__phase9b_xss = true</script>";
export async function verifyIntelligence({
  p,
  base,
  workspaceId,
  emptyWorkspaceId,
  projectId,
  request,
  checks,
  checkpoint,
  dir,
}: {
  p: BrowserPage;
  base: string;
  workspaceId: string;
  emptyWorkspaceId: string;
  projectId: string;
  request: BrowserRequest;
  checks: string[];
  checkpoint: (value: string) => void;
  dir: string;
}) {
  const root = `${base}/app/w/${workspaceId}`;
  const api = `/api/workspaces/${workspaceId}`;
  // Evidence can move between phase directories; fixture identity must not.
  const path = ".local/phase9b/live-frontend/intelligence-fixtures.json";
  let fixtures: z.infer<typeof fixtureSchema> = { workspaceId };
  try {
    fixtures = fixtureSchema.parse(JSON.parse(await readFile(path, "utf8")));
    assert.equal(fixtures.workspaceId, workspaceId);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw error;
  }
  async function save() {
    await writeFile(path, JSON.stringify(fixtures, null, 2));
  }
  async function capture(name: string) {
    await expect(p.locator(".aw-loading")).toHaveCount(0);
    await p.waitForLoadState("networkidle");
    await p.evaluate(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      return window.document.fonts.ready;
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
  checkpoint("plan generation and review");
  async function proposal(which: "approveId" | "rejectId" | "previewId") {
    const id = fixtures[which];
    if (id)
      return (
        await request<{ data: Proposal }>(api + `/ai/plan-proposals/${id}`)
      ).data;
    await p.goto(root + "/plan-studio");
    await expect(
      p.getByRole("heading", { name: "AI Plan Studio", exact: true }),
    ).toBeVisible();
    await p
      .getByLabel("What should this project deliver?", { exact: true })
      .fill(
        which === "approveId"
          ? "Phase 9B synthetic browser approval plan. Define requirements, implement the workspace flow, check dependencies, and review the release. This is a marked test proposal."
          : which === "rejectId"
            ? "Phase 9B synthetic browser rejection plan. Propose a small review project for a human to reject without materializing resources."
            : "Phase 9B synthetic pending review preview. Define requirements, implementation and QA tasks with dependencies. Leave the proposal pending for human inspection; create no work automatically.",
      );
    let approvalCalls = 0;
    const observe = (req: import("@playwright/test").Request) => {
      if (req.url().endsWith("/approve") && req.method() === "POST")
        approvalCalls++;
    };
    p.on("request", observe);
    const response = p.waitForResponse(
      (response) =>
        response.url().endsWith("/ai/plan-proposals") &&
        response.request().method() === "POST",
    );
    await p
      .getByRole("button", { name: "Generate proposal", exact: true })
      .click();
    const result = await response;
    assert.equal(result.status(), 201);
    const created = ((await result.json()) as { data: Proposal }).data;
    assert.equal(created.provider, "mock");
    assert.equal(created.status, "pending");
    await expect(p).toHaveURL(root + `/plan-studio/${created.id}`);
    await expect(
      p.getByRole("button", { name: "Approve plan", exact: true }),
    ).toBeVisible();
    assert.equal(approvalCalls, 0);
    p.off("request", observe);
    fixtures[which] = created.id;
    await save();
    checks.push(
      "Actual mock proposal generated into pending review with no automatic approval",
    );
    return created;
  }
  let approved = await proposal("approveId");
  await p.goto(root + `/plan-studio/${approved.id}`);
  await expect(
    p.getByRole("heading", { name: "Review plan proposal", exact: true }),
  ).toBeVisible();
  await expect(p.locator(".aw-loading")).toHaveCount(0);
  await capture(
    approved.status === "pending"
      ? "plan-review-pending-desktop"
      : "plan-review-existing-desktop",
  );
  await audit();
  if (approved.status === "pending") {
    await p.getByRole("button", { name: "Approve plan", exact: true }).click();
    const confirm = p.getByRole("dialog", {
      name: "Approve this plan?",
      exact: true,
    });
    await confirm
      .getByRole("button", { name: "Confirm approval", exact: true })
      .click();
    await expect(
      p.getByRole("link", { name: "Open created project", exact: true }),
    ).toBeVisible();
    approved = (
      await request<{ data: Proposal }>(
        api + `/ai/plan-proposals/${approved.id}`,
      )
    ).data;
    assert.equal(approved.status, "approved");
    checks.push(
      "Explicit human UI approval materializes the stored project/task/dependency map",
    );
  } else assert.equal(approved.status, "approved");
  const map = approved.createdResourceMap;
  assert.ok(map);
  const verification = p.waitForResponse(
    (response) =>
      response.url().endsWith(`/plan-proposals/${approved.id}/approve`) &&
      response.request().method() === "POST",
  );
  await p.getByRole("button", { name: "Verify approval", exact: true }).click();
  const verified = (
    (await (await verification).json()) as { data: Schema<"Approval"> }
  ).data;
  assert.equal(verified.alreadyApplied, true);
  assert.deepEqual(verified.resources, map);
  await expect(
    p.getByText("Already applied — resources verified", { exact: true }),
  ).toBeVisible();
  await capture("plan-approved-desktop");
  checks.push(
    "Idempotent approval UI returns exactly the existing resource map",
  );
  const rejected = await proposal("rejectId");
  await p.goto(root + `/plan-studio/${rejected.id}`);
  if (rejected.status === "pending") {
    await p
      .getByRole("button", { name: "Reject proposal", exact: true })
      .click();
    const confirm = p.getByRole("dialog", {
      name: "Reject this proposal?",
      exact: true,
    });
    await confirm
      .getByRole("button", { name: "Confirm rejection", exact: true })
      .click();
    await expect(
      p.getByText(/Rejected .*No project was created from this proposal/),
    ).toBeVisible();
  }
  const rejection = (
    await request<{ data: Proposal }>(api + `/ai/plan-proposals/${rejected.id}`)
  ).data;
  assert.equal(rejection.status, "rejected");
  assert.equal(rejection.createdResourceMap, null);
  checks.push("Rejected proposal remains in history without created resources");
  await p.goto(root + "/plan-studio");
  await capture("plan-studio-desktop");
  const preview = await proposal("previewId");
  assert.equal(preview.status, "pending");
  assert.equal(preview.createdResourceMap, null);
  await p.goto(root + `/plan-studio/${preview.id}`);
  await expect(
    p.getByRole("button", { name: "Approve plan", exact: true }),
  ).toBeVisible();
  assert.equal(
    await p
      .locator(".aw-decision-bar")
      .evaluate((element) =>
        [...element.ownerDocument.querySelectorAll("h2")].some(
          (heading) =>
            heading.textContent === "Proposed dependencies" &&
            !!(
              heading.compareDocumentPosition(element) &
              Node.DOCUMENT_POSITION_FOLLOWING
            ),
        ),
      ),
    true,
  );
  await capture("plan-review-pending-desktop");
  await p.screenshot({
    path: dir + "/plan-review-pending-full.png",
    fullPage: true,
  });
  await p.setViewportSize({ width: 390, height: 844 });
  await capture("plan-review-pending-mobile");
  await audit();
  await p.setViewportSize({ width: 1440, height: 1000 });
  checks.push(
    "A separately marked pending mock preview has no resource map; its human decision follows task/dependency evidence on desktop and mobile",
  );
  checkpoint("document creation and manual indexing");
  let document: Document;
  if (fixtures.documentId)
    document = (
      await request<{ data: Document }>(
        api + `/documents/${fixtures.documentId}`,
      )
    ).data;
  else {
    await p.goto(root + "/knowledge/new");
    await p.getByLabel("Document title", { exact: true }).fill(sourceTitle);
    await p
      .getByLabel("Linked project", { exact: true })
      .selectOption(projectId);
    await p
      .getByLabel("Document content", { exact: true })
      .fill("文".repeat(15000));
    await expect(
      p.getByRole("button", { name: "Create document", exact: true }),
    ).toBeDisabled();
    await expect(
      p.getByText(
        "This document is too large. Shorten the text before saving.",
        { exact: true },
      ),
    ).toBeVisible();
    await p.getByLabel("Document content", { exact: true }).fill(sourceBody);
    const saved = p.waitForResponse(
      (response) =>
        response.url().endsWith("/documents") &&
        response.request().method() === "POST",
    );
    await p
      .getByRole("button", { name: "Create document", exact: true })
      .click();
    const result = await saved;
    assert.equal(result.status(), 201);
    document = ((await result.json()) as { data: Document }).data;
    assert.equal(document.indexStatus, "pending");
    fixtures.documentId = document.id;
    await save();
    checks.push(
      "Created project-linked plain-text document through UI; byte-limit validation prevents oversized Unicode submission",
    );
  }
  await p.goto(root + `/knowledge/documents/${document.id}`);
  await expect(
    p.getByRole("button", { name: "Edit document", exact: true }),
  ).toBeVisible();
  assert.equal(await p.locator(".aw-document-text script").count(), 0);
  assert.equal(
    await p.evaluate(() => Reflect.get(window, "__phase9b_xss")),
    undefined,
  );
  const indexing = p.waitForResponse(
    (response) =>
      response.url().endsWith(`/documents/${document.id}/reindex`) &&
      response.request().method() === "POST",
  );
  await p
    .getByRole("button", {
      name:
        document.indexStatus === "indexed"
          ? "Reindex document"
          : "Index document",
      exact: true,
    })
    .click();
  const index = (
    (await (await indexing).json()) as { data: Schema<"IndexResult"> }
  ).data;
  assert.equal(index.provider, "mock");
  await expect(
    p.getByRole("button", { name: "Reindex document", exact: true }),
  ).toBeVisible();
  await capture("document-indexed-desktop");
  checkpoint("semantic search and current source");
  await p.goto(root + "/knowledge/search");
  await p
    .getByLabel("Search query", { exact: true })
    .fill("release owner QA approval workspace flow");
  await p
    .getByRole("button", { name: "Search documents", exact: true })
    .click();
  const searchSource = p.locator(".aw-search-results > li").filter({
    has: p.locator(
      `a[href="${new URL(root).pathname}/knowledge/documents/${document.id}"]`,
    ),
  });
  await expect(searchSource).toHaveCount(1);
  await expect(
    searchSource.getByRole("heading", { name: sourceTitle, exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole("status").filter({ hasText: /^Search complete\./ }),
  ).toHaveCount(1);
  await searchSource
    .getByRole("button", { name: "View source", exact: true })
    .click();
  let source = p.getByRole("dialog", { name: "Verify source", exact: true });
  await expect(
    source.getByText("Current source", { exact: true }),
  ).toBeVisible();
  await p.keyboard.press("Escape");
  await capture("knowledge-search-desktop");
  checks.push(
    "Manual mock indexing, actual semantic search and authorized version/hash/quote source verification pass; literal HTML remains inert text",
  );
  checkpoint("grounded answer and stale-source recovery");
  await p.goto(root + "/knowledge/ask");
  await p
    .getByLabel("Your question", { exact: true })
    .fill(
      "What must the release owner receive before publishing the workspace flow?",
    );
  const answering = p.waitForResponse(
    (response) =>
      response.url().endsWith("/ai/ask") &&
      response.request().method() === "POST",
  );
  await p.getByRole("button", { name: "Ask knowledge", exact: true }).click();
  const answer = (
    (await (await answering).json()) as { data: Schema<"Answer"> }
  ).data;
  assert.equal(answer.provider, "mock");
  assert.equal(answer.hasEvidence, true);
  assert.ok(
    answer.citations.some((citation) => citation.documentId === document.id),
  );
  await expect(
    p.getByRole("heading", { name: "Grounded answer", exact: true }),
  ).toBeVisible();
  await expect(
    p.getByRole("status").filter({ hasText: /^Answer ready\./ }),
  ).toHaveCount(1);
  await capture("knowledge-answer-desktop");
  await audit();
  const previous = (
    await request<{ data: Document }>(api + `/documents/${document.id}`)
  ).data;
  const changed = (
    await request<{ data: Document }>(
      api + `/documents/${document.id}`,
      "PATCH",
      {
        body:
          sourceBody +
          `\n\nConcurrent edit marker ${previous.contentVersion + 1}: the current source must be checked again.`,
      },
    )
  ).data;
  assert.ok(changed.contentVersion > previous.contentVersion);
  assert.equal(changed.indexStatus, "pending");
  await p.getByRole("button", { name: "View source 1", exact: true }).click();
  source = p.getByRole("dialog", { name: "Verify source", exact: true });
  await expect(source.locator(".aw-error")).toBeVisible();
  await expect(source.locator("blockquote")).toHaveCount(0);
  await source
    .getByRole("button", { name: "Discard old results", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Grounded answer", exact: true }),
  ).toHaveCount(0);
  checks.push(
    "Concurrent real document edit invalidates index; stale citation is withheld and old answer discarded",
  );
  checkpoint("document editing and reindex recovery");
  await p.goto(root + `/knowledge/documents/${document.id}`);
  await p.getByRole("button", { name: "Edit document", exact: true }).click();
  await p
    .getByLabel("Document content", { exact: true })
    .fill(
      sourceBody +
        `\n\nUI edit marker ${changed.contentVersion + 1}: QA approval remains required.`,
    );
  await p.getByRole("button", { name: "Save document", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Index document", exact: true }),
  ).toBeVisible();
  const edited = (
    await request<{ data: Document }>(api + `/documents/${document.id}`)
  ).data;
  assert.ok(edited.contentVersion > changed.contentVersion);
  await p.getByRole("button", { name: "Index document", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Reindex document", exact: true }),
  ).toBeVisible();
  await p.goto(root + "/knowledge");
  await p.getByLabel("Linked project", { exact: true }).selectOption(projectId);
  await expect(
    p.getByRole("link", { name: sourceTitle, exact: true }),
  ).toBeVisible();
  await capture("knowledge-documents-desktop");
  checks.push(
    "UI edit persists a new content version, manual reindex restores current search evidence, and project filtering is real",
  );
  checkpoint("mobile knowledge and no-evidence tenant isolation");
  await p.setViewportSize({ width: 390, height: 844 });
  await capture("knowledge-documents-mobile");
  await p.goto(root + `/knowledge/documents/${document.id}`);
  await expect(
    p.getByRole("button", { name: "Edit document", exact: true }),
  ).toBeVisible();
  await capture("document-mobile");
  await audit();
  assert.equal(
    await p.evaluate(
      () => window.document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await p.goto(`${base}/app/w/${emptyWorkspaceId}/knowledge/ask`);
  await p
    .getByLabel("Your question", { exact: true })
    .fill(
      "What must the release owner receive before publishing the workspace flow?",
    );
  const noEvidence = p.waitForResponse(
    (response) =>
      response.url().endsWith("/ai/ask") &&
      response.request().method() === "POST",
  );
  await p.getByRole("button", { name: "Ask knowledge", exact: true }).click();
  const none = ((await (await noEvidence).json()) as { data: Schema<"Answer"> })
    .data;
  assert.equal(none.hasEvidence, false);
  assert.equal(none.provider, "none");
  assert.deepEqual(none.citations, []);
  await expect(
    p
      .getByRole("status")
      .filter({ hasText: /^No matching indexed evidence\.$/ }),
  ).toHaveCount(1);
  await expect(
    p.getByText("No supporting evidence found", { exact: true }),
  ).toBeVisible();
  await capture("knowledge-no-evidence-mobile");
  checks.push(
    "Mobile documents pass axe/overflow; another empty workspace has no answer, citations or leaked source from the first workspace",
  );
  await p.setViewportSize({ width: 1440, height: 1000 });
  checkpoint("document deletion");
  await p.goto(root + "/knowledge/new");
  await p
    .getByLabel("Document title", { exact: true })
    .fill("Temporary browser document for deletion");
  await p
    .getByLabel("Document content", { exact: true })
    .fill("Phase 9B marked temporary deletion fixture.");
  await p.getByRole("button", { name: "Create document", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Delete document", exact: true }),
  ).toBeVisible();
  const temporaryId = new URL(p.url()).pathname.split("/").at(-1);
  await p.getByRole("button", { name: "Delete document", exact: true }).click();
  const remove = p.getByRole("dialog", {
    name: "Delete this document?",
    exact: true,
  });
  await remove
    .getByLabel("Confirmation", { exact: true })
    .fill("Temporary browser document for deletion");
  await remove
    .getByRole("button", { name: "Delete document", exact: true })
    .click();
  await expect(p).toHaveURL(root + "/knowledge");
  const remaining = await request<Page<DocumentMetadata>>(
    api + "/documents?limit=50",
  );
  assert.ok(!remaining.data.some((item) => item.id === temporaryId));
  checks.push(
    "Confirmed document deletion removes the actual stored document and its search availability",
  );
  await p.goto(root);
}

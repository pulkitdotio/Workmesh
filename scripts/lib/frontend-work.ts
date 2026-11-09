import assert from "node:assert/strict";
import { expect, type Page as BrowserPage } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { captureCopy } from "./frontend-copy";
import type { Page, Task, Schema } from "../../src/frontend/api/types";

export type BrowserRequest = <T>(
  path: string,
  method?: string,
  body?: unknown,
) => Promise<T>;
export async function verifyWork({
  p,
  base,
  workspaceId,
  projectId,
  actorId,
  request,
  checks,
  checkpoint,
  dir,
}: {
  p: BrowserPage;
  base: string;
  workspaceId: string;
  projectId: string;
  actorId: string;
  request: BrowserRequest;
  checks: string[];
  checkpoint: (value: string) => void;
  dir: string;
}) {
  const root = `${base}/app/w/${workspaceId}/projects/${projectId}`;
  const api = `/api/workspaces/${workspaceId}/projects/${projectId}`;
  async function capture(name: string) {
    await expect(p.locator(".aw-loading")).toHaveCount(0);
    await p.waitForLoadState("networkidle");
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await p.evaluate(() => document.fonts.ready);
    await p.addStyleTag({ content: "nextjs-portal{display:none}" });
    await p.screenshot({ path: `${dir}/${name}.png` });
    await captureCopy(p, dir, name);
  }
  async function go(view: string) {
    await p.goto(root + (view ? `/${view}` : ""));
    await expect(
      p.getByRole("navigation", { name: "Project views", exact: true }),
    ).toBeVisible();
    await expect(p.locator(".aw-loading")).toHaveCount(0);
  }
  async function tasks() {
    const result = await request<Page<Task>>(api + "/tasks?limit=50");
    assert.equal(
      result.pagination.nextCursor,
      null,
      "Dedicated fixture exceeds bounded task discovery",
    );
    return result.data;
  }
  async function ensureTask(
    title: string,
    options: {
      status?: Task["status"];
      priority?: Task["priority"];
      due?: string;
      assigned?: boolean;
    } = {},
  ) {
    let task = (await tasks()).find((item) => item.title === title);
    if (task) return task;
    await p.getByRole("button", { name: "Create task", exact: true }).click();
    const dialog = p.getByRole("dialog", { name: "Create task", exact: true });
    await dialog.getByLabel("Task title", { exact: true }).fill(title);
    if (options.status)
      await dialog
        .getByLabel("Status", { exact: true })
        .selectOption(options.status);
    if (options.priority)
      await dialog
        .getByLabel("Priority", { exact: true })
        .selectOption(options.priority);
    if (options.due)
      await dialog
        .getByLabel("Due date and time", { exact: true })
        .fill(options.due);
    if (options.assigned)
      await dialog
        .getByLabel("Assignee", { exact: true })
        .selectOption(actorId);
    await dialog
      .getByRole("button", { name: "Create task", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    task = (await tasks()).find((item) => item.title === title);
    assert.ok(task);
    return task;
  }
  checkpoint("task creation");
  await go("tasks");
  const a = await ensureTask("Define acceptance criteria", {
    priority: "urgent",
    due: "2026-11-01T09:00",
    assigned: true,
  });
  const b = await ensureTask("Implement workspace flow", {
    status: "in_progress",
    priority: "high",
  });
  const c = await ensureTask("Review release checklist", {
    priority: "medium",
  });
  checks.push(
    "Created/reused actual tasks through UI with priority, due time and current-member assignment",
  );
  checkpoint("task edit and discussion");
  await p.getByRole("link", { name: c.title, exact: true }).click();
  let detail = p.getByRole("dialog", { name: c.title, exact: true });
  await detail.getByRole("button", { name: "Edit task", exact: true }).click();
  await detail
    .getByLabel("Description", { exact: true })
    .fill("Confirm the release meets the agreed acceptance criteria.");
  await detail.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(
    detail.getByRole("button", { name: "Edit task", exact: true }),
  ).toBeVisible();
  const comments = await request<Page<Schema<"Comment">>>(
    api + `/tasks/${c.id}/comments?limit=50`,
  );
  const comment = "Phase 9B browser verification comment.";
  if (!comments.data.some((item) => item.body === comment)) {
    await detail.getByLabel("Add a comment", { exact: true }).fill(comment);
    await detail
      .getByRole("button", { name: "Post comment", exact: true })
      .click();
    await expect(detail.getByText(comment, { exact: true })).toBeVisible();
  }
  await capture("task-detail-desktop");
  const taskAxe = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    taskAxe.violations.map((v) => v.id),
    [],
  );
  await p.reload();
  detail = p.getByRole("dialog", { name: c.title, exact: true });
  await expect(detail.getByText(comment, { exact: true })).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog")).toHaveCount(0);
  checks.push(
    "Task edit/comment persist, deep link survives refresh, details pass axe and Escape returns context",
  );
  checkpoint("task filters");
  await p.getByLabel("Task priority", { exact: true }).selectOption("urgent");
  await expect(
    p.getByRole("link", { name: a.title, exact: true }),
  ).toBeVisible();
  await expect(p.getByRole("link", { name: b.title, exact: true })).toHaveCount(
    0,
  );
  await p.getByRole("button", { name: "Clear filters", exact: true }).click();
  await capture("tasks-desktop");
  checkpoint("dependency creation and cycle prevention");
  await go("dependencies");
  const initial = await request<Page<Schema<"Dependency">>>(
    api + "/dependencies?limit=50",
  );
  assert.equal(initial.pagination.nextCursor, null);
  for (const [from, to] of [
    [a, b],
    [b, c],
  ] as const) {
    if (
      initial.data.some(
        (edge) =>
          edge.prerequisiteTaskId === from.id && edge.dependentTaskId === to.id,
      )
    )
      continue;
    await p
      .getByLabel("Prerequisite task", { exact: true })
      .selectOption(from.id);
    await p.getByLabel("Dependent task", { exact: true }).selectOption(to.id);
    await p
      .getByRole("button", { name: "Add dependency", exact: true })
      .click();
    await expect(
      p.getByLabel("Prerequisite task", { exact: true }),
    ).toHaveValue("");
  }
  await p.getByLabel("Prerequisite task", { exact: true }).selectOption(c.id);
  await p.getByLabel("Dependent task", { exact: true }).selectOption(a.id);
  await p.getByRole("button", { name: "Add dependency", exact: true }).click();
  await expect(
    p.locator(".aw-error").filter({ hasText: /cycle|acyclic/i }),
  ).toBeVisible();
  const cycleCheck = await request<Page<Schema<"Dependency">>>(
    api + "/dependencies?limit=50",
  );
  assert.equal(cycleCheck.data.length, 2);
  await go("dependencies");
  await expect(p.locator(".react-flow__node")).toHaveCount(3);
  await expect(p.locator(".react-flow__edge")).toHaveCount(2);
  await capture("dependencies-desktop");
  checks.push(
    "Actual directed dependencies rendered; cycle rejected by API without a third edge",
  );
  checkpoint("risk evidence and explicit health summary");
  await go("risks");
  let healthCalls = 0;
  const observe = (req: import("@playwright/test").Request) => {
    if (req.url().endsWith("/ai-summary") && req.method() === "POST")
      healthCalls++;
  };
  p.on("request", observe);
  await p.waitForTimeout(200);
  assert.equal(healthCalls, 0);
  await p
    .getByRole("button", { name: "Generate explanation", exact: true })
    .click();
  await expect(p.getByText("Mock provider", { exact: true })).toBeVisible();
  assert.equal(healthCalls, 1);
  p.off("request", observe);
  await capture("risks-desktop");
  const risks = await request<{ data: Schema<"Risks"> }>(api + "/risks");
  assert.ok(risks.data.overdueTaskIds.includes(a.id));
  assert.ok(
    risks.data.downstreamImpact.some(
      (impact) => impact.pathTaskIds.join(",") === [a.id, b.id, c.id].join(","),
    ),
  );
  await p
    .getByRole("link", { name: "Trace path", exact: true })
    .first()
    .click();
  await expect(p.locator(".aw-graph-highlight").first()).toBeVisible();
  await p.locator(".aw-graph-highlight").first().getByRole("link").click();
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  checks.push(
    "Deterministic overdue/downstream path verified, traced to an actual task; one explicit mock explanation and no auto-generation",
  );
  checkpoint("board transactional status constraints");
  await go("board");
  async function move(task: Task, status: Task["status"], success = true) {
    const card = p
      .locator(".aw-board-task")
      .filter({ has: p.getByRole("link", { name: task.title, exact: true }) });
    await card
      .getByLabel(`Move ${task.title}`, { exact: true })
      .selectOption(status);
    await card.getByRole("button", { name: "Move task", exact: true }).click();
    if (success) {
      await expect
        .poll(
          async () =>
            (await request<{ data: Task }>(api + `/tasks/${task.id}`)).data
              .status,
          { timeout: 15000 },
        )
        .toBe(status);
      await expect(
        card.getByRole("button", { name: "Move task", exact: true }),
      ).toBeDisabled();
    } else await expect(card.locator(".aw-error")).toBeVisible();
  }
  // Start every repeat from a known valid state through actual UI, in reverse dependency order.
  for (const task of [c, b, a]) {
    const current = (await request<{ data: Task }>(api + `/tasks/${task.id}`))
      .data;
    if (current.status === "done") await move(task, "todo");
  }
  await move(b, "done", false);
  assert.notEqual(
    (await request<{ data: Task }>(api + `/tasks/${b.id}`)).data.status,
    "done",
  );
  await move(a, "done");
  await move(b, "done");
  await move(c, "done");
  await move(a, "todo", false);
  assert.equal(
    (await request<{ data: Task }>(api + `/tasks/${a.id}`)).data.status,
    "done",
  );
  await move(c, "todo");
  await move(b, "in_progress");
  await move(a, "blocked");
  await capture("board-desktop");
  checks.push(
    "Board rejects incomplete prerequisites and reopening before completed dependents; successful ordered changes persist",
  );
  checkpoint("mobile work views");
  await p.setViewportSize({ width: 390, height: 844 });
  await capture("board-mobile");
  await go("tasks");
  await capture("tasks-mobile");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  const mobileAxe = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    mobileAxe.violations.map((v) => v.id),
    [],
  );
  await p.setViewportSize({ width: 1440, height: 1000 });
  checkpoint("task deletion");
  const temporary = await ensureTask("Temporary browser task for deletion");
  await p.getByRole("link", { name: temporary.title, exact: true }).click();
  await p.getByRole("button", { name: "Delete task", exact: true }).click();
  const confirmation = p.getByRole("dialog", {
    name: "Delete this task?",
    exact: true,
  });
  await confirmation
    .getByLabel("Confirmation", { exact: true })
    .fill(temporary.title);
  await confirmation
    .getByRole("button", { name: "Delete task", exact: true })
    .click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  assert.ok(!(await tasks()).some((item) => item.id === temporary.id));
  checks.push(
    "Confirmed task deletion removes actual stored task; mobile list/board remain accessible",
  );
  checkpoint("project update and deletion");
  await go("");
  await p.getByRole("button", { name: "Edit project", exact: true }).click();
  const edit = p.getByRole("dialog", { name: "Edit project", exact: true });
  await edit
    .getByLabel("Description", { exact: true })
    .fill("Browser-tested work with real dependencies and risk evidence.");
  await edit.getByLabel("Status", { exact: true }).selectOption("active");
  await edit.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(edit).toHaveCount(0);
  assert.equal(
    (await request<{ data: { status: string } }>(api)).data.status,
    "active",
  );
  await capture("project-overview-desktop");
  await p.goto(`${base}/app/w/${workspaceId}/projects`);
  await p.getByRole("button", { name: "Create project", exact: true }).click();
  const create = p.getByRole("dialog", { name: "Create project", exact: true });
  await create
    .getByLabel("Project name", { exact: true })
    .fill("Temporary browser project for deletion");
  await create
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await expect(p).toHaveURL(/\/projects\/[a-f\d-]+$/);
  const deletedId = new URL(p.url()).pathname.split("/").at(-1);
  await p.getByRole("button", { name: "Delete project", exact: true }).click();
  const remove = p.getByRole("dialog", {
    name: "Delete this project?",
    exact: true,
  });
  await remove
    .getByLabel("Confirmation", { exact: true })
    .fill("Temporary browser project for deletion");
  await remove
    .getByRole("button", { name: "Delete project", exact: true })
    .click();
  await expect(p).toHaveURL(`${base}/app/w/${workspaceId}/projects`);
  const remaining = await request<Page<{ id: string }>>(
    `/api/workspaces/${workspaceId}/projects?limit=50`,
  );
  assert.ok(!remaining.data.some((item) => item.id === deletedId));
  checks.push(
    "Project edit and confirmed project deletion persist through actual APIs",
  );
  await p.goto(`${base}/app/w/${workspaceId}`);
  await expect(p.locator(".aw-overview-summary")).toBeVisible();
  await capture("overview-with-work-desktop");
}

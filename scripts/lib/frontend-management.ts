import assert from "node:assert/strict";
import {
  expect as baseExpect,
  type Page as BrowserPage,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { captureCopy } from "./frontend-copy";
import type {
  Member,
  Page,
  Project,
  Schema,
  Workspace,
} from "../../src/frontend/api/types";
import type { BrowserRequest } from "./frontend-work";
const expect = baseExpect.configure({ timeout: 15000 });

export async function verifyManagement({
  p,
  base,
  workspaceId,
  otherWorkspaceId,
  projectId,
  actorA,
  actorB,
  request,
  secondRequest,
  denied,
  secondPage,
  checks,
  checkpoint,
  dir,
}: {
  p: BrowserPage;
  base: string;
  workspaceId: string;
  otherWorkspaceId: string;
  projectId: string;
  actorA: string;
  actorB: string;
  request: BrowserRequest;
  secondRequest: BrowserRequest;
  denied: (
    actor: number,
    path: string,
    method?: string,
    body?: unknown,
  ) => Promise<number>;
  secondPage: () => Promise<{ page: BrowserPage; close: () => Promise<void> }>;
  checks: string[];
  checkpoint: (value: string) => void;
  dir: string;
}) {
  const root = `${base}/app/w/${workspaceId}`;
  const api = `/api/workspaces/${workspaceId}`;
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
  async function audit(page = p) {
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      result.violations.map((item) => item.id),
      [],
    );
  }
  async function team() {
    await p.goto(root + "/team");
    await expect(
      p.locator(`.aw-desktop-table tr[data-member-user="${actorB}"]`),
    ).toBeVisible();
  }
  async function setRole(role: "admin" | "member" | "viewer") {
    const current = (
      await request<Page<Member>>(api + "/members?limit=50")
    ).data.find((member) => member.userId === actorB);
    assert.ok(current);
    if (current.role === role) return;
    const row = p.locator(`.aw-desktop-table tr[data-member-user="${actorB}"]`);
    await row.getByRole("button", { name: "Change role", exact: true }).click();
    const dialog = p.getByRole("dialog", {
      name: "Change member role",
      exact: true,
    });
    await dialog.getByLabel("New role", { exact: true }).selectOption(role);
    await dialog
      .getByRole("button", { name: "Save role", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect
      .poll(
        async () =>
          (await request<Page<Member>>(api + "/members?limit=50")).data.find(
            (member) => member.userId === actorB,
          )?.role,
      )
      .toBe(role);
  }
  checkpoint("team role changes and owner protection");
  await team();
  const owner = p.locator(`.aw-desktop-table tr[data-member-user="${actorA}"]`);
  await expect(
    owner.getByText("Owner is protected", { exact: true }),
  ).toBeVisible();
  await expect(owner.getByRole("button")).toHaveCount(0);
  assert.equal(
    await denied(0, api + `/members/${actorA}`, "PATCH", { role: "viewer" }),
    403,
  );
  await capture("team-desktop");
  await audit();
  const second = await secondPage();
  const q = second.page;
  try {
    await setRole("viewer");
    await q.goto(root + `/projects/${projectId}/tasks`);
    await expect(
      q.getByRole("navigation", { name: "Project views", exact: true }),
    ).toBeVisible();
    await expect(
      q.getByRole("button", { name: "Create task", exact: true }),
    ).toHaveCount(0);
    await expect(
      q.getByRole("link", { name: "AI Plan Studio", exact: true }),
    ).toHaveCount(0);
    assert.equal(
      await denied(1, api + `/projects/${projectId}`, "PATCH", {
        name: "Forbidden viewer edit",
      }),
      403,
    );
    await q.goto(root + "/plan-studio");
    await expect(
      q.getByRole("heading", {
        name: "Plan Studio needs an owner or admin",
        exact: true,
      }),
    ).toBeVisible();
    await q.goto(root + "/activity");
    await expect(
      q.getByRole("heading", {
        name: "Activity needs an owner or admin",
        exact: true,
      }),
    ).toBeVisible();
    await q.goto(root + "/settings");
    await expect(
      q.getByRole("button", { name: "Save workspace name", exact: true }),
    ).toHaveCount(0);
    await expect(
      q.getByRole("button", { name: "Delete workspace", exact: true }),
    ).toHaveCount(0);
    await setRole("admin");
    await q
      .getByRole("button", { name: "Refresh workspace", exact: true })
      .click();
    await expect(
      q.getByRole("button", { name: "Save workspace name", exact: true }),
    ).toBeVisible();
    await expect(
      q.getByRole("link", { name: "AI Plan Studio", exact: true }),
    ).toBeVisible();
    await expect(
      q.getByRole("button", { name: "Delete workspace", exact: true }),
    ).toHaveCount(0);
    await q.getByRole("link", { name: "AI Plan Studio", exact: true }).click();
    await expect(
      q.getByRole("heading", { name: "AI Plan Studio", exact: true }),
    ).toBeVisible();
    await expect(q.locator(".aw-loading")).toHaveCount(0);
    await setRole("member");
    await q
      .getByRole("button", { name: "Refresh workspace", exact: true })
      .click();
    await expect(
      q.getByRole("heading", {
        name: "Plan Studio needs an owner or admin",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      q.getByRole("button", { name: "Generate proposal", exact: true }),
    ).toHaveCount(0);
    await expect(
      q.getByRole("link", { name: "AI Plan Studio", exact: true }),
    ).toHaveCount(0);
    checks.push(
      "Actual viewer/member/admin role changes update UI and clear previously loaded admin Plan Studio on downgrade; viewer writes and owner-role mutation are denied by real APIs",
    );
    checkpoint("member removal and invitation rejoin");
    const row = p.locator(`.aw-desktop-table tr[data-member-user="${actorB}"]`);
    await row
      .getByRole("button", { name: "Remove member", exact: true })
      .click();
    const remove = p.getByRole("dialog", {
      name: "Remove this member?",
      exact: true,
    });
    await remove
      .getByLabel("Confirmation", { exact: true })
      .fill(`Member ${actorB.slice(0, 8)}`);
    await remove
      .getByRole("button", { name: "Remove member", exact: true })
      .click();
    await expect(remove).toHaveCount(0);
    await q
      .getByRole("button", { name: "Refresh workspace", exact: true })
      .click();
    await expect(
      q.getByRole("heading", {
        name: "This workspace is unavailable",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      q.getByRole("link", { name: "AI Plan Studio", exact: true }),
    ).toHaveCount(0);
    await p
      .getByRole("button", { name: "Create invitation", exact: true })
      .click();
    let invitation = p.getByRole("dialog", {
      name: "Create invitation",
      exact: true,
    });
    await invitation
      .getByLabel("Invitation role", { exact: true })
      .selectOption("member");
    await invitation.getByLabel("Expires in hours", { exact: true }).fill("1");
    const issuedResponse = p.waitForResponse(
      (response) =>
        response.url().endsWith("/invitations") &&
        response.request().method() === "POST",
    );
    await invitation
      .getByRole("button", { name: "Create invitation", exact: true })
      .click();
    const issued = (
      (await (await issuedResponse).json()) as {
        data: Schema<"IssuedInvitation">;
      }
    ).data;
    invitation = p.getByRole("dialog", {
      name: "Save this invitation token",
      exact: true,
    });
    await expect(
      invitation.getByLabel("Invitation token", { exact: true }),
    ).toHaveValue(issued.token);
    await q
      .getByRole("link", { name: "Choose another workspace", exact: false })
      .click();
    await q
      .getByRole("button", { name: "Accept invitation", exact: true })
      .click();
    await q.getByLabel("Invitation token", { exact: true }).fill(issued.token);
    await q
      .getByRole("button", { name: "Join workspace", exact: true })
      .click();
    await expect(q).toHaveURL(root);
    await expect(
      q.getByRole("heading", { name: "Overview", exact: true }),
    ).toBeVisible();
    assert.equal(new URL(q.url()).search, "");
    // Test copy only after this single-use capability has been consumed; never read the OS clipboard.
    await invitation
      .getByRole("button", { name: "Copy token", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await invitation
            .getByRole("button", { name: "Token copied", exact: true })
            .count()) + (await invitation.locator(".aw-error").count()),
      )
      .toBe(1);
    await invitation.getByRole("button", { name: "Done", exact: true }).click();
    await expect(p.getByLabel("Invitation token", { exact: true })).toHaveCount(
      0,
    );
    await p
      .getByRole("button", { name: "Refresh invitations", exact: true })
      .click();
    await expect(
      p
        .locator(`[data-invitation="${issued.id}"]`)
        .getByText("Exhausted", { exact: true }),
    ).toBeVisible();
    checks.push(
      "Removed member loses access immediately on verification; real UI-issued single-use token rejoins, disappears after dismissal and stays out of URLs/artifacts",
    );
    checkpoint("invitation revocation");
    await p
      .getByRole("button", { name: "Create invitation", exact: true })
      .click();
    invitation = p.getByRole("dialog", {
      name: "Create invitation",
      exact: true,
    });
    await invitation
      .getByLabel("Invitation role", { exact: true })
      .selectOption("viewer");
    const revocableResponse = p.waitForResponse(
      (response) =>
        response.url().endsWith("/invitations") &&
        response.request().method() === "POST",
    );
    await invitation
      .getByRole("button", { name: "Create invitation", exact: true })
      .click();
    const revocable = (
      (await (await revocableResponse).json()) as {
        data: Schema<"IssuedInvitation">;
      }
    ).data;
    await p.getByRole("button", { name: "Done", exact: true }).click();
    const active = p.locator(`[data-invitation="${revocable.id}"]`);
    await active
      .getByRole("button", { name: "Revoke invitation", exact: true })
      .click();
    const revoke = p.getByRole("dialog", {
      name: "Revoke this invitation?",
      exact: true,
    });
    await revoke.getByLabel("Confirmation", { exact: true }).fill("revoke");
    await revoke
      .getByRole("button", { name: "Revoke invitation", exact: true })
      .click();
    await expect(active.getByText("Revoked", { exact: true })).toBeVisible();
    const metadata = await request<Page<Schema<"Invitation">>>(
      api + "/invitations?limit=50",
    );
    assert.ok(metadata.data.every((item) => !("token" in item)));
    checks.push(
      "Invitation revocation and exhausted/revoked metadata are actual API state; raw tokens are never returned by list API",
    );
    checkpoint("cross-user tenant isolation");
    let privateWorkspace: Workspace | undefined;
    let cursor: string | null = null;
    for (let i = 0; i < 12; i++) {
      const batch: Page<Workspace> = await secondRequest<Page<Workspace>>(
        `/api/workspaces?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
      );
      privateWorkspace = batch.data.find(
        (item) =>
          item.name === "Phase 9B private second-user workspace" &&
          item.role === "owner",
      );
      if (privateWorkspace) break;
      cursor = batch.pagination.nextCursor;
      if (!cursor) break;
    }
    if (!privateWorkspace)
      privateWorkspace = (
        await secondRequest<{ data: Workspace }>("/api/workspaces", "POST", {
          name: "Phase 9B private second-user workspace",
        })
      ).data;
    const projects = await secondRequest<Page<Project>>(
      `/api/workspaces/${privateWorkspace.id}/projects?limit=50`,
    );
    let privateProject = projects.data.find(
      (item) => item.name === "Phase 9B private project",
    );
    if (!privateProject)
      privateProject = (
        await secondRequest<{ data: Project }>(
          `/api/workspaces/${privateWorkspace.id}/projects`,
          "POST",
          {
            name: "Phase 9B private project",
            description: "Marked tenant-isolation fixture",
            status: "planned",
          },
        )
      ).data;
    assert.equal(
      await denied(0, `/api/workspaces/${privateWorkspace.id}`),
      404,
    );
    assert.equal(await denied(0, api + `/projects/${privateProject.id}`), 404);
    await p.goto(`${base}/app/w/${privateWorkspace.id}`);
    await expect(
      p.getByRole("heading", {
        name: "This workspace is unavailable",
        exact: true,
      }),
    ).toBeVisible();
    await expect(p.getByText(privateProject.name, { exact: true })).toHaveCount(
      0,
    );
    await p.goto(root + `/projects/${privateProject.id}`);
    await expect(p.locator(".aw-error")).toBeVisible();
    await expect(
      p.getByRole("heading", { name: privateProject.name, exact: true }),
    ).toHaveCount(0);
    checks.push(
      "Private second-user workspace and foreign nested project deny access in real HTTP and browser UI without disclosing project content",
    );
  } finally {
    await second.close();
  }
  checkpoint("audit activity");
  await p.goto(root + "/activity");
  await expect(p.locator(".aw-activity-list > li").first()).toBeVisible();
  const events = await request<Page<Schema<"AuditEvent">>>(
    api + "/audit-events?limit=20",
  );
  assert.ok(
    events.data.some((event) => event.action === "membership.role_changed"),
  );
  await p.getByText("Event details", { exact: true }).first().click();
  await expect(p.locator(".aw-json").first()).toBeVisible();
  if (await p.getByRole("button", { name: "Load more", exact: true }).count()) {
    const count = await p.locator(".aw-activity-list > li").count();
    await p.getByRole("button", { name: "Load more", exact: true }).click();
    await expect
      .poll(() => p.locator(".aw-activity-list > li").count())
      .toBeGreaterThan(count);
  }
  await capture("activity-desktop");
  await audit();
  checkpoint("workspace settings rename");
  await p.goto(`${base}/app/w/${otherWorkspaceId}/settings`);
  const original = (
    await request<{ data: Workspace }>(`/api/workspaces/${otherWorkspaceId}`)
  ).data.name;
  const renamed = original + " renamed";
  await p.getByLabel("Workspace name", { exact: true }).fill(renamed);
  await p
    .getByRole("button", { name: "Save workspace name", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (
          await request<{ data: Workspace }>(
            `/api/workspaces/${otherWorkspaceId}`,
          )
        ).data.name,
    )
    .toBe(renamed);
  const notice = p.locator('.aw-toast[role="status"]');
  await expect(notice).toHaveText("Workspace renamed");
  await notice.hover();
  // Exceed the ordinary five-second expiry while the actual notice is read.
  await p.waitForTimeout(5500);
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "Dismiss notification" }).focus();
  await p.mouse.move(0, 0);
  await p.waitForTimeout(5500);
  await expect(notice).toBeVisible();
  await p.getByLabel("Workspace name", { exact: true }).focus();
  await expect(notice).toBeHidden({ timeout: 7000 });
  checks.push(
    "Actual success notice pauses expiry on hover and keyboard focus, then resumes on blur",
  );
  await p.getByLabel("Workspace name", { exact: true }).fill(original);
  await p
    .getByRole("button", { name: "Save workspace name", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (
          await request<{ data: Workspace }>(
            `/api/workspaces/${otherWorkspaceId}`,
          )
        ).data.name,
    )
    .toBe(original);
  await capture("settings-desktop");
  await audit();
  await p.setViewportSize({ width: 390, height: 844 });
  await capture("settings-mobile");
  await p.goto(root + "/team");
  await expect(p.locator(".aw-mobile-list > li").first()).toBeVisible();
  await capture("team-mobile");
  await audit();
  await p.getByRole("button", { name: "Open navigation", exact: true }).click();
  await capture("navigation-complete-mobile");
  await p.keyboard.press("Escape");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  await p.setViewportSize({ width: 1440, height: 1000 });
  checks.push(
    "Audit history pagination/details and reversible workspace rename persist; settings/team/mobile navigation pass axe/overflow",
  );
  checkpoint("workspace deletion");
  await p.goto(base + "/app");
  await p
    .getByLabel("Workspace name", { exact: true })
    .fill("Phase 9B temporary workspace for deletion");
  await p
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(p).toHaveURL(/\/app\/w\/[a-f\d-]+$/);
  const temporaryId = new URL(p.url()).pathname.split("/").at(-1)!;
  await p.goto(`${base}/app/w/${temporaryId}/settings`);
  await p
    .getByRole("button", { name: "Delete workspace", exact: true })
    .click();
  const removeWorkspace = p.getByRole("dialog", {
    name: "Delete this workspace?",
    exact: true,
  });
  await removeWorkspace
    .getByLabel("Confirmation", { exact: true })
    .fill("Phase 9B temporary workspace for deletion");
  await removeWorkspace
    .getByRole("button", { name: "Delete workspace", exact: true })
    .click();
  await expect(p).toHaveURL(base + "/app");
  assert.equal(await denied(0, `/api/workspaces/${temporaryId}`), 404);
  await p.goto(`${base}/app/w/${temporaryId}`);
  await expect(
    p.getByRole("heading", {
      name: "This workspace is unavailable",
      exact: true,
    }),
  ).toBeVisible();
  checks.push(
    "Owner-confirmed workspace deletion deactivates only the marked temporary workspace and blocks subsequent access",
  );
  await p.goto(root);
}

import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  chromium,
  expect as baseExpect,
  type Page as BrowserPage,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import nextEnv from "@next/env";
import { z } from "zod";
import { liveIdentities } from "./lib/live-identities";
import { verifyWork } from "./lib/frontend-work";
import { verifyIntelligence } from "./lib/frontend-intelligence";
import { verifyManagement } from "./lib/frontend-management";
import { verifyEdges } from "./lib/frontend-edges";
import { captureCopy } from "./lib/frontend-copy";
import type {
  Page,
  Project,
  Workspace,
  Member,
  Schema,
} from "../src/frontend/api/types";

// Explicitly opt in: real marked test users, real API writes, no production users.
// No tracing, storageState, passwords, bearer tokens or raw invitation tokens in artifacts.
const checks: string[] = [];
const expect = baseExpect.configure({ timeout: 15000 });
let checkpoint = "startup";
async function main() {
  if (!process.argv.includes("--apply"))
    throw new Error("Explicit --apply required");
  nextEnv.loadEnvConfig(process.cwd(), false, {
    info() {},
    error() {},
  });
  const base = process.env.FRONTEND_TEST_BASE_URL ?? "http://127.0.0.1:3000";
  const target = new URL(base);
  assert.ok(
    ["localhost", "127.0.0.1"].includes(target.hostname),
    "Localhost only",
  );
  const identities = await liveIdentities();
  const fixture = z
    .object({
      users: z.array(
        z.object({
          email: z.email().endsWith("@example.test"),
          password: z.string().min(40),
          id: z.uuid(),
        }),
      ),
    })
    .parse(JSON.parse(await readFile(".local/auth-test-users.json", "utf8")));
  const dir = process.env.FRONTEND_QA_DIR ?? ".local/phase9b/live-frontend";
  assert.ok(
    /^\.local\/[a-zA-Z0-9/_-]+$/.test(dir) && !dir.includes(".."),
    "QA artifacts must stay under the ignored local directory",
  );
  await mkdir(dir, { recursive: true });
  async function request<T>(
    actor: number,
    path: string,
    method = "GET",
    body?: unknown,
  ): Promise<T> {
    const identity = identities[actor];
    assert.ok(identity);
    const response = await fetch(base + path, {
      method,
      headers: {
        Authorization: `Bearer ${identity.token}`,
        "Content-Type": "application/json",
        "X-AI-Require-Mock": "true",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(130000),
    });
    assert.ok(response.ok, `API ${method} failed with ${response.status}`);
    return response.json() as Promise<T>;
  }
  async function findWorkspace(actor: number, name: string) {
    let cursor: string | null = null;
    let match: Workspace | undefined;
    for (let i = 0; i < 12; i++) {
      const result: Page<Workspace> = await request(
        actor,
        `/api/workspaces?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
      );
      for (const item of result.data)
        if (item.name === name && item.role === "owner") {
          assert.equal(match, undefined, "Ambiguous fixture");
          match = item;
        }
      cursor = result.pagination.nextCursor;
      if (!cursor) return match;
    }
    throw new Error("Bounded fixture discovery exhausted");
  }
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  let activePage: BrowserPage | undefined;
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const p = await context.newPage();
    activePage = p;
    let pageErrors = 0;
    p.on("pageerror", () => pageErrors++);
    await context.route(`${base}/api/**`, (route) =>
      route.continue({
        headers: { ...route.request().headers(), "x-ai-require-mock": "true" },
      }),
    );
    async function login(page: BrowserPage, actor: number) {
      const user = fixture.users[actor];
      assert.ok(user);
      await page.goto(base + "/login");
      await page.getByLabel("Email", { exact: true }).fill(user.email);
      await page.getByLabel("Password", { exact: true }).fill(user.password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page).toHaveURL(base + "/app");
      await expect(
        page.getByRole("heading", {
          name: "Choose your workspace",
          exact: true,
        }),
      ).toBeVisible();
    }
    async function settled() {
      await p
        .locator(".aw-dashboard-empty,.aw-overview-summary")
        .first()
        .waitFor();
      await expect(p.locator(".aw-error")).toHaveCount(0);
    }
    async function capture(name: string) {
      await expect(p.locator(".aw-loading")).toHaveCount(0);
      await p.waitForLoadState("networkidle");
      await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await p.evaluate(() => document.fonts.ready);
      await p.addStyleTag({ content: "nextjs-portal{display:none}" });
      await p.screenshot({ path: `${dir}/${name}.png` });
      await captureCopy(p, dir, name);
    }
    async function ensureWorkspace(actor: number, name: string) {
      let w = await findWorkspace(actor, name);
      if (!w) {
        await p.goto(base + "/app");
        await p.getByLabel("Workspace name", { exact: true }).fill(name);
        await p
          .getByRole("button", { name: "Create workspace", exact: true })
          .click();
        await expect(p).toHaveURL(/\/app\/w\/[a-f\d-]+$/);
        w = (
          await request<{ data: Workspace }>(
            actor,
            "/api/workspaces/" + new URL(p.url()).pathname.split("/").at(-1),
          )
        ).data;
        checks.push("Created marked workspace through actual UI");
      }
      return w;
    }
    checkpoint = "authentication";
    await p.goto(base + "/app");
    await expect(p).toHaveURL(/\/login\?next=/);
    await login(p, 0);
    checks.push("Actual sign-in verifies API identity");
    const a = await ensureWorkspace(0, "Phase 9B browser workspace A");
    const a2 = await ensureWorkspace(0, "Phase 9B browser workspace A2");
    await p.goto(`${base}/app/w/${a.id}`);
    await settled();
    checkpoint = "project creation";
    const projects = await request<Page<Project>>(
      0,
      `/api/workspaces/${a.id}/projects?limit=50`,
    );
    let project = projects.data.find(
      (item) => item.name === "Phase 9B browser project",
    );
    if (!project) {
      await p
        .getByRole("button", { name: "Create project", exact: true })
        .click();
      const dialog = p.getByRole("dialog", {
        name: "Create project",
        exact: true,
      });
      await dialog
        .getByLabel("Project name", { exact: true })
        .fill("Phase 9B browser project");
      await dialog
        .getByRole("button", { name: "Create project", exact: true })
        .click();
      await expect(p).toHaveURL(/\/projects\/[a-f\d-]+$/);
      project = (
        await request<{ data: Project }>(
          0,
          `/api/workspaces/${a.id}/projects/${new URL(p.url()).pathname.split("/").at(-1)}`,
        )
      ).data;
      checks.push("Project created through actual UI/API/database flow");
    }
    await p.goto(`${base}/app/w/${a.id}`);
    await settled();
    await p
      .getByText("Phase 9B browser project", { exact: true })
      .first()
      .waitFor();
    await capture("overview-populated-desktop");
    checkpoint = "workspace switching";
    await p.getByRole("button", { name: /Switch workspace/ }).click();
    await p.getByRole("menuitem", { name: a2.name, exact: false }).click();
    await expect(p).toHaveURL(`${base}/app/w/${a2.id}`);
    await settled();
    await expect(
      p.getByText("Phase 9B browser project", { exact: true }),
    ).toHaveCount(0);
    await p.getByRole("button", { name: /Switch workspace/ }).click();
    await p.getByRole("menuitem", { name: a.name, exact: true }).click();
    await expect(p).toHaveURL(`${base}/app/w/${a.id}`);
    await settled();
    checks.push(
      "Workspace switch clears previous tenant content and returns to actual project",
    );
    const axe = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    assert.deepEqual(
      axe.violations.map((v) => v.id),
      [],
    );
    checks.push("Populated desktop overview has no axe violations");
    await p.setViewportSize({ width: 390, height: 844 });
    await capture("overview-populated-mobile");
    await p
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
    await expect(
      p.getByRole("dialog", { name: "Navigation", exact: true }),
    ).toBeVisible();
    await capture("navigation-mobile");
    await p.keyboard.press("Escape");
    await expect(
      p.getByRole("button", { name: "Open navigation", exact: true }),
    ).toBeFocused();
    await p.setViewportSize({ width: 1440, height: 1000 });
    checkpoint = "invitation redemption";
    const members = await request<Page<Member>>(
      0,
      `/api/workspaces/${a.id}/members?limit=50`,
    );
    if (!members.data.some((member) => member.userId === identities[1]!.id)) {
      const issued = await request<{ data: Schema<"IssuedInvitation"> }>(
        0,
        `/api/workspaces/${a.id}/invitations`,
        "POST",
        { role: "member", expiresInHours: 1, maxUses: 1 },
      );
      const second = await browser.newContext();
      const q = await second.newPage();
      await login(q, 1);
      await q
        .getByRole("button", { name: "Accept invitation", exact: true })
        .click();
      await q
        .getByLabel("Invitation token", { exact: true })
        .fill(issued.data.token);
      await q
        .getByRole("button", { name: "Join workspace", exact: true })
        .click();
      await expect(q).toHaveURL(`${base}/app/w/${a.id}`);
      assert.equal(new URL(q.url()).search, "");
      await expect(
        q.getByRole("heading", { name: "Overview", exact: true }),
      ).toBeVisible();
      await second.close();
      checks.push(
        "API-issued opaque invitation redeemed through actual second-user UI; token absent from URL",
      );
    } else
      checks.push(
        "Reused already redeemed marked membership; no duplicate redemption claimed",
      );
    if (
      !process.argv.includes("--only-edges") &&
      !process.argv.includes("--only-intelligence") &&
      !process.argv.includes("--only-management")
    )
      await verifyWork({
        p,
        base,
        workspaceId: a.id,
        projectId: project.id,
        actorId: identities[0]!.id,
        request: <T>(path: string, method?: string, body?: unknown) =>
          request<T>(0, path, method, body),
        checks,
        checkpoint: (value) => {
          checkpoint = value;
        },
        dir,
      });
    if (
      !process.argv.includes("--only-management") &&
      !process.argv.includes("--only-edges")
    )
      await verifyIntelligence({
        p,
        base,
        workspaceId: a.id,
        emptyWorkspaceId: a2.id,
        projectId: project.id,
        request: <T>(path: string, method?: string, body?: unknown) =>
          request<T>(0, path, method, body),
        checks,
        checkpoint: (value) => {
          checkpoint = value;
        },
        dir,
      });
    if (!process.argv.includes("--only-edges"))
      await verifyManagement({
        p,
        base,
        workspaceId: a.id,
        otherWorkspaceId: a2.id,
        projectId: project.id,
        actorA: identities[0]!.id,
        actorB: identities[1]!.id,
        request: <T>(path: string, method?: string, body?: unknown) =>
          request<T>(0, path, method, body),
        secondRequest: <T>(path: string, method?: string, body?: unknown) =>
          request<T>(1, path, method, body),
        denied: async (actor, path, method = "GET", body) => {
          const response = await fetch(base + path, {
            method,
            headers: {
              Authorization: `Bearer ${identities[actor]!.token}`,
              "Content-Type": "application/json",
              "X-AI-Require-Mock": "true",
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(30000),
          });
          assert.ok([403, 404].includes(response.status));
          return response.status;
        },
        secondPage: async () => {
          const context = await browser.newContext({
            viewport: { width: 1440, height: 1000 },
          });
          const page = await context.newPage();
          page.on("pageerror", () => pageErrors++);
          await context.route(`${base}/api/**`, (route) =>
            route.continue({
              headers: {
                ...route.request().headers(),
                "x-ai-require-mock": "true",
              },
            }),
          );
          await login(page, 1);
          return { page, close: () => context.close() };
        },
        checks,
        checkpoint: (value) => {
          checkpoint = value;
        },
        dir,
      });
    await verifyEdges({
      p,
      base,
      workspaceId: a.id,
      projectId: project.id,
      request: <T>(path: string, method?: string, body?: unknown) =>
        request<T>(0, path, method, body),
      reauthenticate: async (page, destination) => {
        const user = fixture.users[0]!;
        await page.getByLabel("Email", { exact: true }).fill(user.email);
        await page.getByLabel("Password", { exact: true }).fill(user.password);
        await page
          .getByRole("button", { name: "Sign in", exact: true })
          .click();
        await expect(page).toHaveURL(destination);
      },
      touchPage: async () => {
        const context = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        const page = await context.newPage();
        page.on("pageerror", () => pageErrors++);
        await context.route(`${base}/api/**`, (route) =>
          route.continue({
            headers: {
              ...route.request().headers(),
              "x-ai-require-mock": "true",
            },
          }),
        );
        await login(page, 0);
        return { page, close: () => context.close() };
      },
      checks,
      checkpoint: (value) => {
        checkpoint = value;
      },
      dir,
    });
    checkpoint = "logout";
    await p.getByRole("button", { name: /Open account menu/ }).click();
    await p.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(p).toHaveURL(/\/login/);
    await p.goto(`${base}/app/w/${a.id}`);
    await expect(p).toHaveURL(/\/login\?next=/);
    checks.push(
      "Logout removes private UI and protected navigation requires sign-in",
    );
    assert.equal(pageErrors, 0);
    await writeFile(
      dir + "/report.json",
      JSON.stringify(
        {
          checks,
          pageErrors,
          realAuth: true,
          realDatabase: true,
          ai: "Mock-only requests; no Gemini generation or embedding calls",
          workspaceA: a.id,
          workspaceA2: a2.id,
          projectId: project.id,
        },
        null,
        2,
      ),
    );
    console.log(
      JSON.stringify(
        {
          checks,
          pageErrors,
          ai: "Mock-only requests; no Gemini generation or embedding calls",
          result: "PASS",
        },
        null,
        2,
      ),
    );
    await context.close();
  } catch (error) {
    if (activePage && !activePage.isClosed())
      console.error(
        JSON.stringify({
          checkpoint,
          assertionSites:
            error instanceof Error
              ? [
                  ...new Set(
                    error.stack?.match(/scripts[\\/][\w\\/.-]+\.ts:\d+:\d+/g) ??
                      [],
                  ),
                ]
              : [],
          path: new URL(activePage.url()).pathname,
          headings: await activePage.locator("h1").allTextContents(),
          safeAlerts: (
            await activePage.locator(".aw-error").allTextContents()
          ).map((value) => value.slice(0, 500)),
          devOverlayElements: await activePage.locator("nextjs-portal").count(),
          searchResultCount: await activePage
            .locator(".aw-search-results > li")
            .count(),
          statusMessages: await activePage
            .locator('[role="status"]')
            .allTextContents(),
        }),
      );
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch(() => {
  console.error(
    `Frontend live verification failed at ${checkpoint}. No credentials or raw error payload recorded.`,
  );
  process.exitCode = 1;
});

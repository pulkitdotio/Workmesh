import { expect, test } from "@playwright/test";

test.use({ baseURL: "http://localhost:3000" });

for (const verifyIdentity of [true, false]) {
  test(`sign-in ${verifyIdentity ? "opens a fresh app document" : "stays on the form when identity verification fails"}`, async ({
    page,
  }) => {
    // These responses exist only in this isolated test context. No real Auth
    // request or forged session reaches the application's actual API.
    const userId = "00000000-0000-4000-8000-000000000001";
    const expires = Math.floor(Date.now() / 1000) + 3600;
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const accessToken = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, exp: expires, role: "authenticated" })}.synthetic-test-signature`;
    const user = {
      id: userId,
      aud: "authenticated",
      role: "authenticated",
      email: "navigation-regression@example.test",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {},
      created_at: "2026-11-01T00:00:00Z",
    };
    let signIns = 0;
    let identityChecks = 0;
    let appDocuments = 0;
    let preHandoffRouterRequests = 0;
    let verifiedBeforeNavigation = false;
    page.on("request", (request) => {
      if (
        request.isNavigationRequest() &&
        new URL(request.url()).pathname === "/app"
      ) {
        appDocuments++;
        verifiedBeforeNavigation = identityChecks > 0;
      }
    });
    await page.route("**/auth/v1/**", async (route) => {
      expect(new URL(route.request().url()).pathname).toBe("/auth/v1/token");
      signIns++;
      await route.fulfill({
        json: {
          access_token: accessToken,
          token_type: "bearer",
          expires_in: 3600,
          expires_at: expires,
          refresh_token: "synthetic-refresh-token",
          user,
        },
      });
    });
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/me") {
        identityChecks++;
        await route.fulfill({
          status: verifyIdentity ? 200 : 503,
          json: verifyIdentity
            ? {
                data: {
                  id: userId,
                  profile: { displayName: null },
                  workspaces: [],
                  pagination: { limit: 50, nextCursor: null },
                },
              }
            : {
                error: {
                  code: "AUTH_UNAVAILABLE",
                  message: "Authentication is temporarily unavailable.",
                  details: null,
                },
              },
        });
      } else {
        expect(path).toBe("/api/workspaces");
        await route.fulfill({
          json: { data: [], pagination: { limit: 20, nextCursor: null } },
        });
      }
    });
    // Simulate a stale or interrupted App Router transition. A verified login
    // must cross the auth boundary without depending on this cached RSC path.
    await page.route("**/app?**", (route) => {
      if (route.request().isNavigationRequest()) return route.continue();
      // Production may prefetch app links after the fresh document opens.
      // Only a client transition attempted before that handoff is a regression.
      if (appDocuments === 0) preHandoffRouterRequests++;
      return route.abort();
    });
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(user.email);
    await page
      .getByLabel("Password", { exact: true })
      .fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    if (verifyIdentity) {
      await expect(
        page.getByRole("heading", {
          name: "Choose your workspace",
          exact: true,
        }),
      ).toBeVisible();
      await expect(page).toHaveTitle("Workspace — Workmesh");
      await expect(
        page.getByRole("link", { name: "Workmesh home" }),
      ).toHaveText("Workmesh");
      expect(appDocuments).toBe(1);
      expect(preHandoffRouterRequests).toBe(0);
      expect(verifiedBeforeNavigation).toBe(true);
      // A persisted, verified session must not hide either public auth form.
      for (const path of ["/login", "/signup"]) {
        await page.goto(`${path}?next=https://foreign.invalid`);
        await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
        await expect(
          page.getByLabel("Password", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("link", {
            name: "Continue to workspace",
            exact: true,
          }),
        ).toHaveAttribute("href", "/app");
        expect(new URL(page.url()).pathname).toBe(path);
        expect(appDocuments).toBe(1);
      }
      await page
        .getByRole("link", { name: "Continue to workspace", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Choose your workspace",
          exact: true,
        }),
      ).toBeVisible();
      expect(appDocuments).toBe(2);
    } else {
      await expect(page.locator('.aw-error[role="alert"]')).toBeVisible();
      await expect(page).toHaveURL(/\/login$/);
      expect(appDocuments).toBe(0);
      const verification = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/api/me",
      );
      await page.goto("/signup");
      await verification;
      await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Continue to workspace", exact: true }),
      ).toHaveCount(0);
      expect(appDocuments).toBe(0);
    }
    expect(signIns).toBe(1);
  });
}

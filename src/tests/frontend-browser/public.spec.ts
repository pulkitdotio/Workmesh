import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { captureCopy } from "../../../scripts/lib/frontend-copy";

for (const width of [1440, 390, 320]) {
  test(`public authentication is accessible and functional at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.goto("/");
    const hero = page.getByRole("region", {
      name: "Turn ideas into execution with AI.",
    });
    const signup = hero.getByRole("link", { name: "Sign up", exact: true });
    const login = hero.getByRole("link", { name: "Log in", exact: true });
    await expect(signup).toHaveAttribute("href", "/signup");
    await expect(login).toHaveAttribute("href", "/login");
    for (const action of [signup, login]) {
      expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await signup.click();
    await expect(page).toHaveTitle("Create account — Workmesh");
    await expect(page.getByRole("link", { name: "Workmesh home" })).toHaveText(
      "Workmesh",
    );
    await expect(
      page.getByRole("heading", { name: "Create your account", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to home", exact: true }).click();
    await page
      .locator(".hero-actions")
      .getByRole("link", { name: "Log in", exact: true })
      .click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page).toHaveTitle("Sign in — Workmesh");
    await expect(page.getByText("New to Workmesh?")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Sign in to Workmesh" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Sign in to Workmesh" }),
    ).toHaveCSS("font-size", "20px");
    expect(
      (await page
        .getByRole("link", { name: "Create an account", exact: true })
        .boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
    await page
      .getByLabel("Password", { exact: true })
      .fill("synthetic-ui-only");
    await page
      .getByRole("button", { name: "Show password", exact: true })
      .click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
      "type",
      "text",
    );
    await page
      .getByRole("button", { name: "Hide password", exact: true })
      .click();
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
      "type",
      "password",
    );
    await page.getByLabel("Password", { exact: true }).clear();
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      audit.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map((node) => node.target),
      })),
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await mkdir(".local/phase9b/public", { recursive: true });
    await captureCopy(page, ".local/phase9b/public", `login-${width}`);
    await page.screenshot({
      path: `.local/phase9b/public/login-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("link", { name: "Create an account", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Create your account", exact: true }),
    ).toBeVisible();
    let signupRequests = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/auth/v1/signup"))
        signupRequests++;
    });
    await page.getByLabel("Email", { exact: true }).fill("invalid-email");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    expect(
      await page
        .getByLabel("Email", { exact: true })
        .evaluate((input) => (input as HTMLInputElement).validity.valid),
    ).toBe(false);
    expect(signupRequests).toBe(0);
    await page.getByLabel("Email", { exact: true }).clear();
    await page.getByLabel("Password", { exact: true }).clear();
    await captureCopy(page, ".local/phase9b/public", `signup-${width}`);
    await page.screenshot({
      path: `.local/phase9b/public/signup-${width}.png`,
      fullPage: true,
    });
  });
}

test("protected destinations cannot redirect outside the app", async ({
  page,
}) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.goto("/login?next=https://foreign.invalid");
  await expect(
    page.getByRole("heading", { name: "Sign in to Workmesh" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeEnabled();
});

test("confirmation and invalid callback provide real recovery destinations", async ({
  page,
}) => {
  await page.goto("/check-email");
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Return to sign in" }),
  ).toHaveAttribute("href", "/login");
  await page.goto("/auth/callback");
  await expect(
    page.getByRole("heading", { name: "Confirmation needs attention" }),
  ).toBeVisible();
  await expect(page.locator(".aw-error[role=alert]")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Return to sign in" }),
  ).toHaveAttribute("href", "/login");
});

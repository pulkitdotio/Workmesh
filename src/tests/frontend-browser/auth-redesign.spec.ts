import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("auth shell keeps split/stacked layouts, readable controls and the full-viewport landscape", async ({
  page,
}) => {
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
    [360, 800],
    [320, 800],
    [390, 500],
  ]) {
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto("/signup");
    const geometry = await page.evaluate(() => {
      const box = (s: string) =>
        document.querySelector(s)!.getBoundingClientRect();
      const art = box(".aw-auth-artwork"),
        form = box(".aw-auth-form-panel"),
        card = box(".aw-auth-glass"),
        mountains = box(".aw-auth-landscape");
      return {
        art: { x: art.x, y: art.y, right: art.right, bottom: art.bottom },
        form: { x: form.x, y: form.y },
        card: { x: card.x, y: card.y, width: card.width, height: card.height },
        mainPadding: parseFloat(
          getComputedStyle(document.querySelector(".aw-auth-main")!).paddingTop,
        ),
        formBackdrop: getComputedStyle(
          document.querySelector(".aw-auth-form-panel")!,
          "::after",
        ).backdropFilter,
        landscape: {
          x: mountains.x,
          y: mountains.y,
          width: mountains.width,
          height: mountains.height,
          image: getComputedStyle(document.querySelector(".aw-auth-landscape")!)
            .backgroundImage,
          size: getComputedStyle(document.querySelector(".aw-auth-landscape")!)
            .backgroundSize,
        },
        overflow: document.documentElement.scrollWidth > innerWidth,
        inputs: [...document.querySelectorAll("input")].map((el) => ({
          size: getComputedStyle(el).fontSize,
          height: el.getBoundingClientRect().height,
        })),
        targets: [...document.querySelectorAll("button,.aw-auth-bottom a")].map(
          (el) => ({
            width: el.getBoundingClientRect().width,
            height: el.getBoundingClientRect().height,
          }),
        ),
      };
    });
    expect(geometry.overflow).toBe(false);
    expect(geometry.formBackdrop).not.toBe("none");
    expect(
      Math.abs(geometry.card.x + geometry.card.width / 2 - width! / 2),
    ).toBeLessThan(0.1);
    if (geometry.card.height + geometry.mainPadding * 2 <= height!)
      expect(
        Math.abs(geometry.card.y + geometry.card.height / 2 - height! / 2),
      ).toBeLessThan(0.1);
    expect(geometry.landscape).toMatchObject({
      x: 0,
      y: 0,
      width,
      height,
      size: "cover",
    });
    expect(geometry.landscape.image).toContain("/images/auth-watchtower.jpeg");
    if (width! > 700)
      expect(geometry.art.right).toBeLessThanOrEqual(geometry.form.x + 1);
    else expect(geometry.art.bottom).toBeLessThanOrEqual(geometry.form.y + 1);
    for (const input of geometry.inputs) {
      expect(input.size).toBe("16px");
      expect(input.height).toBeGreaterThanOrEqual(44);
    }
    for (const target of geometry.targets) {
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      page.getByRole("button", { name: "Create account", exact: true }),
    ).toBeInViewport();
  }
});

test("signup validation and confirmation work with isolated Auth responses", async ({
  page,
}) => {
  let requests = 0;
  await page.route("**/auth/v1/**", async (route) => {
    expect(new URL(route.request().url()).pathname).toBe("/auth/v1/signup");
    requests++;
    await route.fulfill({
      json: {
        user: {
          id: "00000000-0000-4000-8000-000000000002",
          aud: "authenticated",
          role: "authenticated",
          email: "new-account@example.test",
          app_metadata: {},
          user_metadata: {},
          created_at: "2026-11-14T00:00:00Z",
        },
        session: null,
      },
    });
  });
  await page.goto("/signup");
  await page
    .getByLabel("Email", { exact: true })
    .fill("new-account@example.test");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  expect(requests).toBe(0);
  expect(
    await page
      .getByLabel("Password", { exact: true })
      .evaluate((el) => (el as HTMLInputElement).validity.tooShort),
  ).toBe(true);
  await page
    .getByLabel("Password", { exact: true })
    .fill("synthetic-only-password");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/check-email$/);
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
  expect(requests).toBe(1);
});

test("pending/error states, tab order and changed confirmation screens remain accessible", async ({
  page,
}) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/auth/v1/**", async (route) => {
    await wait;
    await route.fulfill({
      status: 400,
      json: {
        code: "invalid_credentials",
        error_code: "invalid_credentials",
        msg: "Invalid login credentials",
      },
    });
  });
  await page.goto("/login?reason=session-expired");
  await expect(
    page.getByText("Sign in again to continue.", { exact: false }),
  ).toBeVisible();
  await page
    .getByLabel("Email", { exact: true })
    .fill("error-case@example.test");
  await page.getByLabel("Email", { exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await page
    .getByLabel("Password", { exact: true })
    .fill("synthetic-only-password");
  await page.keyboard.press("Tab");
  const toggle = page.getByRole("button", {
    name: "Show password",
    exact: true,
  });
  await expect(toggle).toBeFocused();
  expect(await toggle.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    "solid",
  );
  await page.keyboard.press("Tab");
  const submit = page.locator('form button[type="submit"]');
  await expect(submit).toBeFocused();
  await submit.click();
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAttribute("aria-busy", "true");
  release();
  await expect(page.locator('.aw-auth-card [role="alert"]')).toContainText(
    "The email or password is incorrect.",
  );
  await expect(submit).toBeEnabled();
  for (const path of [
    "/login?reason=session-expired",
    "/signup",
    "/check-email",
    "/auth/callback",
  ]) {
    await page.goto(path);
    if (path === "/auth/callback")
      await expect(
        page.getByRole("heading", { name: "Confirmation needs attention" }),
      ).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  }
});

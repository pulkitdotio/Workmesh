import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";

const reviewDirectory = ".local/ui-review";
const viewports = [
  { width: 1920, height: 1080 },
  { width: 1672, height: 941 },
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
  { width: 320, height: 800 },
  // CSS reflow equivalent to 200% zoom from 1440×900.
  { width: 720, height: 450 },
];

for (const viewport of viewports) {
  test(`landing renders accessibly at ${viewport.width} × ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    const failedRequests: string[] = [];
    const apiRequests: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("requestfailed", (request) => failedRequests.push(request.url()));
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/"))
        apiRequests.push(request.url());
    });
    await page.goto("/");
    await expect(page).toHaveTitle(/^Workmesh/);
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
      "content",
      "Workmesh",
    );
    const headerBrand = page
      .getByRole("banner")
      .getByRole("link", { name: "Workmesh home" });
    await expect(headerBrand).toHaveText("Workmesh");
    await page.evaluate(() => document.fonts.ready);
    // Contrast must be measured after the preserved hero's opacity entrance.
    await expect(page.locator("#hero-heading")).toHaveAttribute(
      "data-opening-complete",
      "true",
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Turn ideas into execution with AI.",
    );
    await expect(
      page.getByRole("list", { name: "What you can track on a task" }),
    ).toBeVisible();
    await expect(page.locator(".wm-stage-note > h3")).toHaveText([
      "Write the brief",
      "Review the proposal",
      "Make the decision",
    ]);
    await expect(
      page.locator(
        ".landing-dark button, .landing-dark input, .landing-dark textarea",
      ),
    ).toHaveCount(0);
    const footer = page.getByRole("contentinfo");
    await expect(
      footer.getByRole("link", { name: "Workmesh home" }),
    ).toHaveText("Workmesh");
    await expect(footer.locator(".seascape-footer-copyright")).toHaveText(
      "© 2026 Workmesh",
    );
    await expect(
      footer.getByRole("navigation", { name: "Footer navigation" }),
    ).toBeVisible();
    await expect(footer.getByRole("link")).toHaveCount(7);
    await expect(
      footer.getByRole("link", { name: "Sign up", exact: true }),
    ).toHaveAttribute("href", "/signup");
    await expect(
      footer.getByRole("link", { name: "Log in", exact: true }),
    ).toHaveAttribute("href", "/login");
    await expect(footer.locator(".seascape-footer-artwork")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(footer.locator("img")).toHaveAttribute("alt", "");
    await footer.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        footer
          .locator("img")
          .evaluate(
            (image: HTMLImageElement) =>
              image.complete && image.naturalWidth > 0,
          ),
      )
      .toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(page.locator(".wm-path-art .wm-ring-center")).toHaveText(
      "Task",
    );
    await expect(page.locator(".landing-dark").first()).toHaveCSS(
      "background-color",
      "rgb(9, 9, 9)",
    );
    await expect(page.locator(".hero-landscape")).toHaveCSS(
      "background-image",
      /mountains\.svg/,
    );
    for (const link of await page.locator('a[href^="#"]').all()) {
      const href = await link.getAttribute("href");
      if (href && href !== "#") await expect(page.locator(href)).toHaveCount(1);
    }
    const external = page.locator('a[target="_blank"]');
    for (const link of await external.all()) {
      await expect(link).toHaveAttribute(
        "href",
        "https://github.com/pulkitdotio/AI-Work-OS",
      );
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const outside = await page
      .locator("a:visible,button:visible")
      .evaluateAll((elements) =>
        elements
          .filter((el) => {
            const box = el.getBoundingClientRect();
            return box.left < -1 || box.right > innerWidth + 1;
          })
          .map((el) => el.textContent),
      );
    expect(outside).toEqual([]);
    const a11y = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      a11y.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          reason: n.failureSummary,
        })),
      })),
    ).toEqual([]);
    await mkdir(reviewDirectory, { recursive: true });
    await page.screenshot({
      path: `${reviewDirectory}/landing-${viewport.width}-hero.png`,
    });
    await page.screenshot({
      path: `${reviewDirectory}/landing-${viewport.width}-full.png`,
      fullPage: true,
    });
    expect(errors).toEqual([]);
    expect(failedRequests).toEqual([]);
    expect(apiRequests).toEqual([]);
  });
}

test("mobile navigation supports keyboard, dismissal, and real section destinations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.locator(".menu-toggle");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const nav = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(nav).toBeVisible();
  const openMenuA11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(openMenuA11y.violations.map((violation) => violation.id)).toEqual([]);
  await page.screenshot({ path: `${reviewDirectory}/landing-mobile-menu.png` });
  await page.keyboard.press("Tab");
  await expect(
    nav.getByRole("link", { name: "Product", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await nav.getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/#how-it-works$/);
  await expect(nav).toBeHidden();
  await expect(page.locator("#how-it-works")).toBeFocused();
  await page.goto("/");
  await toggle.click();
  await page.locator(".hero").click({ position: { x: 5, y: 400 } });
  await expect(nav).toBeHidden();
  await toggle.click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(nav).toBeHidden();
});

test("exploration and source citation work without application or AI requests", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page
    .locator(".landing-header")
    .getByRole("link", { name: "Explore Product" })
    .click();
  await expect(page).toHaveURL(/#product$/);
  await expect(page.locator("#product")).toBeInViewport();
  await page
    .getByRole("link", { name: "Planning rules · Source passage" })
    .click();
  await expect(page).toHaveURL(/#sample-source$/);
  await expect(page.locator("#sample-source")).toBeFocused();
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ data: { status: "ok" } });
  const me = await request.get("/api/me");
  expect(me.status()).toBe(401);
});

test("reduced motion and keyboard focus remain visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  expect(
    await page
      .locator("html")
      .evaluate((el) => getComputedStyle(el).scrollBehavior),
  ).toBe("auto");
  const primary = page.locator(".hero-actions .button").first();
  await primary.focus();
  expect(
    await primary.evaluate((el) => getComputedStyle(el).outlineStyle),
  ).toBe("solid");
  await primary.hover();
  await expect(primary).toHaveCSS("transform", "none");
  await expect(primary).toHaveCSS("transition-duration", "0s");
});

test("lower-page keyboard navigation reveals every focused link immediately", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator("#hero-heading")).toHaveAttribute(
      "data-opening-complete",
      "true",
    );
    await page.locator(".hero-actions .button").last().focus();
    const links = page.locator(
      ".landing-dark a:visible, .seascape-footer a:visible",
    );
    for (const link of await links.all()) {
      await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      // Native focus scrolling commits on the next rendering frame. Bound this
      // to 150ms so inherited long smooth scrolling cannot satisfy the check.
      await expect
        .poll(
          () =>
            link.evaluate((el) => {
              const box = el.getBoundingClientRect();
              // Browser scroll offsets round to whole pixels; rects are fractional.
              const hit = document.elementFromPoint(
                box.left + box.width / 2,
                box.top + box.height / 2,
              );
              return (
                box.top >= -1 &&
                box.bottom <= innerHeight + 1 &&
                el.contains(hit)
              );
            }),
          {
            timeout: 150,
            intervals: [16, 16, 32, 64],
            message: `${width}px: ${await link.textContent()}`,
          },
        )
        .toBe(true);
      await expect(link).toHaveCSS("outline-style", "solid");
      await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
    }
  }
});

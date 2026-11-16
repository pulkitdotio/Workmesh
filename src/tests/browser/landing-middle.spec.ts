import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { knowledgeExcerpt } from "../../components/landing/fixtures";

for (const width of [1440, 1280, 768, 390, 360, 320, 720]) {
  test(`rebuilt compositions keep truthful and readable evidence at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 720 ? 450 : 900 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".landing-dark > section")).toHaveCount(5);
    await expect(page.locator(".mm-proposal-list > li strong")).toHaveText([
      "Backend API",
      "Frontend Integration",
      "QA",
      "Launch",
    ]);
    await expect(page.locator(".mm-dependency-path h3")).toHaveText([
      "Backend API",
      "Frontend Integration",
      "QA",
      "Launch",
    ]);
    await expect(page.locator(".mm-answer-quotation blockquote")).toHaveText(
      knowledgeExcerpt,
    );
    await expect(page.locator("#sample-source mark")).toHaveText(
      knowledgeExcerpt,
    );
    await expect(page.locator(".mm-app-compact .mm-view-current")).toHaveText(
      "Board",
    );
    await expect(
      page.locator(".mm-workspace-stage .mm-view-current"),
    ).toHaveText("Tasks");
    await expect(page.locator(".mm-ending a").first()).toHaveAttribute(
      "href",
      "/signup",
    );
    await expect(page.locator(".mm-plan-window .mm-demo-label")).toContainText(
      "Synthetic proposal demo",
    );
    await expect(page.locator(".mm-knowledge-stage")).not.toContainText(
      /predictive|autonomous|99.9%|trusted by/i,
    );
    // Real diagram geometry: each edge follows its prerequisite, never reverses.
    const boxes = await page
      .locator(".mm-dependency-path > li")
      .evaluateAll((es) =>
        es.map((e) => {
          const b = e.getBoundingClientRect();
          return { x: b.x, y: b.y, right: b.right, bottom: b.bottom };
        }),
      );
    for (let i = 1; i < boxes.length; i++) {
      if (width <= 700)
        expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.bottom);
      else expect(boxes[i]!.x).toBeGreaterThan(boxes[i - 1]!.right);
    }
    // No source passage is obscured by the foreground answer at paired widths.
    if (width > 700) {
      const right = await page.locator("#sample-source mark").evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return Math.max(...Array.from(r.getClientRects(), (b) => b.right));
      });
      expect(right).toBeLessThan(
        (await page.locator(".mm-answer-panel").boundingBox())!.x,
      );
    }
    await page.locator(".mm-citation").click();
    await expect(page).toHaveURL(/#sample-source$/);
    await expect(page.locator("#sample-source")).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const root = ".local/heroui-middle/after";
    await mkdir(root, { recursive: true });
    for (const id of [
      "product",
      "how-it-works",
      "features",
      "knowledge",
      "team-work",
    ]) {
      // Remove only the citation's focus/target state for representative captures.
      await page.evaluate(() => {
        history.replaceState(null, "", location.pathname);
        (document.activeElement as HTMLElement)?.blur();
      });
      await page
        .locator(`#${id}`)
        .screenshot({ path: `${root}/${id}-${width}.png` });
    }
  });
}

test("marketing motion stays optional and every real action has immediate keyboard focus", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const link of await page.locator(".landing-dark a:visible").all()) {
    await link.focus();
    await expect(link).toHaveCSS("outline-style", "solid");
    await expect(link).toHaveCSS("transition-duration", "0s");
  }
  const animations = await page
    .locator(".landing-dark")
    .evaluate((el) => el.getAnimations({ subtree: true }).length);
  expect(animations).toBe(0);
});

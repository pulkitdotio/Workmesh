import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import {
  pixelDifference,
  freezeHeadlineForScreenshot,
  restoreHistoricalLandingWordmark,
} from "../frontend-browser/pixels";

// Reviewed persistent-word headline after the owner-requested shift fix.
// Original Phase 9D captures remain in .local/hero-smooth/baseline; unchanged hero
// regions are separately checked against those originals during capture.
const baseline =
  process.env.CURRENT_HERO_BASELINE_DIR ?? ".local/hero-smooth/baseline";
for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
  [320, 800],
] as const) {
  test(`entire current hero including auth actions stays identical at ${width}px`, async ({
    page,
  }) => {
    test.skip(
      !existsSync(`${baseline}/hero-${width}.png`),
      "Provide the reviewed stable-headline CURRENT_HERO_BASELINE_DIR; source guards always run separately.",
    );
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("h1 .hero-word")).toHaveCount(6);
    await expect(page.locator("#hero-heading")).toHaveAttribute(
      "data-opening-complete",
      "true",
    );
    await freezeHeadlineForScreenshot(page);
    await restoreHistoricalLandingWordmark(page);
    await page.mouse.move(0, 0);
    await mkdir(".local/phase9d/hero-regression", { recursive: true });
    async function compare(name: string) {
      const current = await page.screenshot();
      await writeFile(`.local/phase9d/hero-regression/${name}.png`, current);
      expect(
        await pixelDifference(
          page,
          await readFile(`${baseline}/${name}.png`),
          current,
          { tolerateActionRasterRounding: true },
        ),
        name,
      ).toEqual({ sameSize: true, changedPixels: 0 });
    }
    await compare(`hero-${width}`);
    // Match the pre-edit capture sequence. A full-page capture can invalidate
    // Chromium's terrain raster at 1024px; compare the same raster lifecycle.
    await page.screenshot({ fullPage: true });
    await page.locator(".hero-actions .button").first().hover();
    await page.waitForTimeout(350);
    await compare(`hero-hover-${width}`);
    if (width === 390) {
      await page.mouse.move(0, 0);
      await page.waitForTimeout(350);
      await page.locator(".menu-toggle").click();
      await compare(`hero-menu-${width}`);
    }
  });
}

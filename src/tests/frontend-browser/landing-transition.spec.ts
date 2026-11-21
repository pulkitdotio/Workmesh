import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  pixelDifference,
  freezeHeadlineForScreenshot,
  restoreHistoricalLandingWordmark,
} from "./pixels";

async function captureLanding(page: Page, historical = false) {
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1 .hero-word")).toHaveCount(6);
  await expect(page.locator("#hero-heading")).toHaveAttribute(
    "data-opening-complete",
    "true",
  );
  await freezeHeadlineForScreenshot(page);
  if (historical) await restoreHistoricalLandingWordmark(page);
  await page
    .locator("footer")
    .evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  await expect
    .poll(() =>
      page
        .locator("footer img")
        .evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
        ),
    )
    .toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.mouse.move(0, 0);
  return page.screenshot({ fullPage: true });
}

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`app styling preserves the seascape landing after client navigation at ${width}px`, async ({
    page,
  }) => {
    // Isolate auth CSS leakage from historical browser/raster differences.
    // Independent landing freeze tests retain their approved static goldens.
    const file = process.env.LANDING_BASELINE_DIR
      ? `${process.env.LANDING_BASELINE_DIR}/full-${width}.png`
      : undefined;
    test.skip(
      !!file && !existsSync(file),
      "Supply the reviewed footer LANDING_BASELINE_DIR; hero has an independent pre-edit comparison.",
    );
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const direct = await captureLanding(page);
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Sign in to Workmesh", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to home", exact: true }).click();
    await expect(page).toHaveURL("http://127.0.0.1:3000/");
    const current = await captureLanding(page, !!file);
    await mkdir(".local/phase9b/landing-transition", { recursive: true });
    await writeFile(
      `.local/phase9b/landing-transition/direct-${width}.png`,
      direct,
    );
    await writeFile(
      `.local/phase9b/landing-transition/full-${width}.png`,
      current,
    );
    expect(
      await pixelDifference(
        page,
        file ? await readFile(file) : direct,
        current,
        {
          tolerateActionRasterRounding: true,
        },
      ),
    ).toEqual({
      sameSize: true,
      changedPixels: 0,
    });
  });
}

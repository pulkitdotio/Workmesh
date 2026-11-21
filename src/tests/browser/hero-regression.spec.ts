import { expect, test, type Page } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  pixelDifference,
  freezeHeadlineForScreenshot,
  restoreHistoricalLandingWordmark,
} from "../frontend-browser/pixels";

// Approved at b8fb460, except the owner's 2026-11-10 auth CTA replacement.
// Original screenshots are retained; only the measured action region is excluded.
// Owner-authorized persistent-word entrance: reviewed resting captures now use
// stable word spans. All historical goldens remain in their original folders.
const frozenFiles: Record<string, string> = {
  "src/components/landing/hero-headline.tsx":
    "a9c56b1cd178d3f173cefad34648d452a80c897c74f52864a64fed2d51584e9c",
  // Phase 9A-R removed obsolete lower-page CSS only; all 81 shared/frozen rules
  // were independently compared to b8fb460 before this new file digest was set.
  "app/globals.css":
    "a19cc39ae0f9fd631eb83a606c50931bff51583915a66d01a0b6f31e60ae5d13",
  "app/layout.tsx":
    "4488842b76d08038e4a83bc0d4c39a08a3b37f540da6f15e933362e63105a3c5",
  "src/components/landing/hero.tsx":
    "5d3676382e42531c0c32b0bb80948852fa112d1f7a4636360a3e2cbb7e3ab300",
  "src/components/landing/header.tsx":
    "50c3fbbf37a63bf913a154e984725a80c77e6462719fe4f943c5eb3687fd1e7a",
  "src/components/landing/shared.tsx":
    "1db30b44417a45630ac4eeea4e189dc6b7a643ed166f5c35e72e126520c23e86",
  "public/mountains.svg":
    "ba86c28688b3b94646ba20b11233f5b4b8f67b6b3d512b309716a8d844039e7a",
  "public/fonts/InterVariable-latin.woff2":
    "01ee53a2d0ae40bb27365d76f4c92914e4d38c119c4656ad6b74d95f1ab82c3f",
};
const baselineDir =
  process.env.HERO_BASELINE_DIR ?? ".local/hero-smooth/baseline";
const afterDir = ".local/phase9ar/hero-regression";

test("approved hero source, Workmesh brand, font and terrain match their digests", async () => {
  for (const [file, digest] of Object.entries(frozenFiles)) {
    expect(
      createHash("sha256")
        .update(await readFile(file))
        .digest("hex"),
      file,
    ).toBe(digest);
  }
});

async function comparePixels(
  page: Page,
  name: string,
  screenshot: Buffer,
  regionHeight?: number,
) {
  const baseline = path.join(baselineDir, `${name}.png`);
  test.skip(
    !existsSync(baseline),
    "The owner-approved visual baseline is local and intentionally ignored. See docs/FRONTEND_DESIGN.md.",
  );
  await mkdir(afterDir, { recursive: true });
  const current = path.join(afterDir, `${name}.png`);
  await import("node:fs/promises").then((fs) =>
    fs.writeFile(current, screenshot),
  );
  const before = await readFile(baseline);
  const difference = await pixelDifference(page, before, screenshot, {
    ignoreAuthActions: true,
    regionHeight,
  });
  expect(
    difference,
    `Frozen hero drift: ${current} versus ${baseline}`,
  ).toEqual({ sameSize: true, changedPixels: 0 });
}

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`hero pixels outside auth actions and hover at ${width} × ${height}`, async ({
    page,
  }) => {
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
    await comparePixels(page, `hero-${width}`, await page.screenshot());
    await page.locator(".hero-actions .button").first().hover();
    await page.waitForTimeout(300);
    await comparePixels(page, `hero-hover-${width}`, await page.screenshot());
    if (width === 390) {
      await page.mouse.move(0, 0);
      await page.locator(".menu-toggle").click();
      // The original menu golden caught the CTA hover-exit mid-transition.
      // Compare the complete header/disclosure region. The full idle and settled
      // CTA states are compared above, without refreshing the approved goldens.
      await comparePixels(
        page,
        `hero-menu-${width}`,
        await page.screenshot(),
        320,
      );
    }
  });
}

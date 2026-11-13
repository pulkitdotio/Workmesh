import { expect, test } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  pixelDifference,
  freezeHeadlineForScreenshot,
} from "../frontend-browser/pixels";
const frozen: Record<string, string> = JSON.parse(
  readFileSync("src/tests/browser/landing-source-digests.json", "utf8"),
);

test("reviewed Phase 9D marketing sources and protected hero assets match their digests", async () => {
  for (const [file, digest] of Object.entries(frozen)) {
    expect(
      createHash("sha256")
        .update(await readFile(file))
        .digest("hex"),
      file,
    ).toBe(digest);
  }
});

// Only full-page expectations change for the authorized footer refinement.
// Historical hero images and the current hero's pre-edit captures stay intact.
const baseline =
  process.env.LANDING_BASELINE_DIR ?? ".local/footer-mobile/verified";
for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`reviewed seascape landing is pixel-identical at ${width} × ${height}`, async ({
    page,
  }) => {
    const file = `${baseline}/full-${width}.png`;
    test.skip(
      !existsSync(file),
      "Reviewed footer baselines are local. Supply LANDING_BASELINE_DIR; current hero is separately compared against pre-edit captures.",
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
    await page
      .locator("footer")
      .evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
    await expect
      .poll(() =>
        page
          .locator("footer img")
          .evaluate(
            (image: HTMLImageElement) =>
              image.complete && image.naturalWidth > 0,
          ),
      )
      .toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.mouse.move(0, 0);
    const current = await page.screenshot({ fullPage: true });
    await mkdir(".local/phase9d/landing-final", { recursive: true });
    await writeFile(`.local/phase9d/landing-final/full-${width}.png`, current);
    const result = await pixelDifference(page, await readFile(file), current, {
      tolerateActionRasterRounding: true,
    });
    expect(result).toEqual({ sameSize: true, changedPixels: 0 });
  });
}

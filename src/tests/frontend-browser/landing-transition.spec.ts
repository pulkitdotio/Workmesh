import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pixelDifference } from "./pixels";

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`app styling preserves landing outside auth CTAs after client navigation at ${width}px`, async ({
    page,
  }) => {
    const file = `${process.env.LANDING_BASELINE_DIR ?? ".local/phase9b/baseline"}/full-${width}.png`;
    test.skip(
      !existsSync(file),
      "Supply the original approved LANDING_BASELINE_DIR; never refresh it from changed UI.",
    );
    await page.setViewportSize({ width, height });
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Sign in to AI Work OS", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to home", exact: true }).click();
    await expect(page).toHaveURL("http://127.0.0.1:3000/");
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    const current = await page.screenshot({ fullPage: true });
    await mkdir(".local/phase9b/landing-transition", { recursive: true });
    await writeFile(
      `.local/phase9b/landing-transition/full-${width}.png`,
      current,
    );
    expect(
      await pixelDifference(page, await readFile(file), current, {
        ignoreAuthActions: true,
      }),
    ).toEqual({
      sameSize: true,
      changedPixels: 0,
    });
  });
}

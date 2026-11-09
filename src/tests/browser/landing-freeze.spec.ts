import { expect, test } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pixelDifference } from "../frontend-browser/pixels";
const frozen: Record<string, string> = JSON.parse(
  readFileSync("src/tests/browser/landing-source-digests.json", "utf8"),
);

test("all approved marketing sources and assets remain unchanged", async () => {
  for (const [file, digest] of Object.entries(frozen)) {
    expect(
      createHash("sha256")
        .update(await readFile(file))
        .digest("hex"),
      file,
    ).toBe(digest);
  }
});

const baseline = process.env.LANDING_BASELINE_DIR ?? ".local/phase9b/baseline";
for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`landing is pixel-identical outside auth actions at ${width} × ${height}`, async ({
    page,
  }) => {
    const file = `${baseline}/full-${width}.png`;
    test.skip(
      !existsSync(file),
      "Approved landing baselines are intentionally local. Supply LANDING_BASELINE_DIR; never refresh from the changed app.",
    );
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    const current = await page.screenshot({ fullPage: true });
    await mkdir(".local/phase9b/landing-final", { recursive: true });
    await writeFile(`.local/phase9b/landing-final/full-${width}.png`, current);
    const result = await pixelDifference(page, await readFile(file), current, {
      ignoreAuthActions: true,
    });
    expect(result).toEqual({ sameSize: true, changedPixels: 0 });
  });
}

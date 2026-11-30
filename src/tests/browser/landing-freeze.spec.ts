import { expect, test } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  pixelDifference,
  freezeHeadlineForScreenshot,
  restoreHistoricalLandingWordmark,
} from "../frontend-browser/pixels";

// The footer hashes include the gradient reveal. Keep the other protected sources frozen.
const historical: Record<string, string> = JSON.parse(
  readFileSync("src/tests/browser/landing-source-digests.json", "utf8"),
);
const redesigned = new Set([
  "app/page.tsx",
  "src/components/landing/dark.css",
  "src/components/landing/features.tsx",
  "src/components/landing/fixtures.ts",
  "src/components/landing/product-preview.tsx",
]);

test("original header, hero, footer, fonts and global sources retain their protected hashes", async () => {
  for (const [file, digest] of Object.entries(historical)) {
    if (redesigned.has(file)) continue;
    const source = await readFile(file);
    expect(createHash("sha256").update(source).digest("hex"), file).toBe(
      digest,
    );
  }
  const composition = await readFile("app/page.tsx", "utf8");
  expect(composition).toMatch(
    /<LandingHeader\s*\/>[\s\S]*<Hero\s*\/>[\s\S]*<DarkSurface>[\s\S]*<\/DarkSurface>\s*<\/main>[\s\S]*<LandingFooter\s*\/>/,
  );
});

// Whole-page goldens intentionally remain historical: the middle has changed.
// Compare each protected boundary independently at its equivalent scroll position.
const baseline =
  process.env.MIDDLE_PROTECTED_BASELINE_DIR ?? ".local/heroui-middle";
const originalGeometry: {
  width: number;
  region: string;
  geometry: { width: number; height: number; children: unknown[] };
}[] = existsSync(`${baseline}/original-protected-geometry.json`)
  ? JSON.parse(
      readFileSync(`${baseline}/original-protected-geometry.json`, "utf8"),
    )
  : [];
for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
  [360, 800],
  [320, 800],
] as const) {
  test(`hero and fully revealed footer stay identical at ${width}px`, async ({
    page,
  }) => {
    test.skip(
      !existsSync(`${baseline}/original-normalized-footer-${width}.png`),
      "Pre-redesign region captures are local. Provide MIDDLE_PROTECTED_BASELINE_DIR; immutable source guards always run.",
    );
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("#hero-heading")).toHaveAttribute(
      "data-opening-complete",
      "true",
    );
    await freezeHeadlineForScreenshot(page);
    await restoreHistoricalLandingWordmark(page);
    await page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });
    await page.mouse.move(0, 0);
    const output = ".local/heroui-middle/after";
    await mkdir(output, { recursive: true });
    const compare = async (region: string, current: Buffer) => {
      await writeFile(`${output}/${region}-${width}.png`, current);
      expect(
        await pixelDifference(
          page,
          await readFile(
            `${baseline}/${region.startsWith("hero") ? "before-" : "original-normalized-"}${region}-${width}.png`,
          ),
          current,
          {
            tolerateActionRasterRounding: region.startsWith("hero"),
            // A fractional final row samples outside the protected region.
            // Compare every fully covered row; exact geometry is checked below.
            regionHeight: region.startsWith("hero")
              ? undefined
              : Math.floor(
                  originalGeometry.find(
                    (g) => g.width === width && g.region === region,
                  )!.geometry.height,
                ),
          },
        ),
        region,
      ).toEqual({ sameSize: true, changedPixels: 0 });
    };
    // Baselines are taken after the initial action entrance is settled.
    await expect
      .poll(() =>
        page
          .locator(".hero-actions")
          .evaluate((el) =>
            el.getAnimations().some((a) => a.playState === "running"),
          ),
      )
      .toBe(false);
    await compare("hero", await page.screenshot());
    await page.locator(".hero-actions .button").first().hover();
    await page.waitForTimeout(350);
    await compare("hero-hover", await page.screenshot());
    await page.mouse.move(0, 0);
    await page.waitForTimeout(350);
    const footer = page.locator("footer");
    await page.evaluate(() =>
      scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await footer
      .locator("img")
      .evaluate((img: HTMLImageElement) => img.decode());
    // A different middle height changes fractional document coordinates, which
    // changes raster phase even for identical footer CSS. Give both original
    // and current regions the same pixel origin; do not mask or relax pixels.
    // Remove only the reveal positioning to compare the same pixel origin.
    await page.addStyleTag({
      content: ".footer-reveal-pin { position: static; }",
    });
    await footer.evaluate((el) => {
      // Compare the artwork at its original intrinsic size. The reveal test covers the shipping height.
      el.style.setProperty("--footer-content-shift", "0px");
      el.style.minHeight = "0";
      el.style.position = "fixed";
      el.style.top = "0";
      el.style.left = "0";
      el.style.right = "0";
      el.style.zIndex = "999";
    });
    const geometry = await footer.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        width: r.width,
        height: r.height,
        children: [...el.querySelectorAll("a,img,h2")].map((c) => {
          const b = c.getBoundingClientRect();
          return {
            tag: c.tagName,
            x: b.x - r.x,
            y: b.y - r.y,
            width: b.width,
            height: b.height,
          };
        }),
      };
    });
    expect(geometry).toEqual(
      originalGeometry.find((g) => g.width === width && g.region === "footer")
        ?.geometry,
    );
    await compare("footer", await footer.screenshot());
  });
}

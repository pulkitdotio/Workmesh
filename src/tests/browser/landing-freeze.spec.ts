import { expect, test } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  pixelDifference,
  freezeHeadlineForScreenshot,
  restoreHistoricalLandingWordmark,
} from "../frontend-browser/pixels";

// Retain the complete historical manifest. The owner reopened exactly these
// middle/composition files; every other original digest still protects its file.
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

test("original header, hero, footer, fonts and global sources retain their historical hashes", async () => {
  for (const [file, digest] of Object.entries(historical)) {
    if (redesigned.has(file)) continue;
    let source = await readFile(file);
    if (file === "src/components/landing/footer.css") {
      // The owner reopened only the fade's desktop/mobile height declarations.
      // Canonicalize those two values; every other footer byte stays protected.
      const css = source.toString("utf8");
      expect(css).toContain("height: clamp(312px, 22.5vw, 378px);");
      expect(css).toContain("height: 222px;");
      source = Buffer.from(
        css
          .replace(
            "height: clamp(312px, 22.5vw, 378px);",
            "height: clamp(180px, 13vw, 220px);",
          )
          .replace("height: 222px;", "height: 128px;"),
      );
    }
    expect(createHash("sha256").update(source).digest("hex"), file).toBe(
      digest,
    );
  }
  const composition = await readFile("app/page.tsx", "utf8");
  expect(composition).toMatch(
    /<LandingHeader\s*\/>[\s\S]*<Hero\s*\/>[\s\S]*<DarkSurface>[\s\S]*<\/DarkSurface>\s*<FooterTransition\s*\/>[\s\S]*<LandingFooter\s*\/>/,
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
  test(`hero/footer stay identical and fade only stretches at ${width}px`, async ({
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
    await footer.evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
    await footer
      .locator("img")
      .evaluate((img: HTMLImageElement) => img.decode());
    // A different middle height changes fractional document coordinates, which
    // changes raster phase even for identical footer CSS. Give both original
    // and current regions the same pixel origin; do not mask or relax pixels.
    for (const [region, locator] of [
      ["footer", footer],
      ["transition", page.locator(".footer-transition")],
    ] as const) {
      const old = await locator.getAttribute("style");
      if (region === "transition") {
        const expectedHeight =
          width > 700 ? Math.min(378, Math.max(312, width * 0.225)) : 222;
        expect((await locator.boundingBox())!.height).toBeCloseTo(
          expectedHeight,
          1,
        );
        // Compare the unchanged gradient colors/stops at the original height.
        // The stretched shipping height is asserted independently above.
        const originalHeight = originalGeometry.find(
          (g) => g.width === width && g.region === region,
        )!.geometry.height;
        await locator.evaluate((el, height) => {
          el.style.height = height + "px";
        }, originalHeight);
      }
      await locator.evaluate((el) => {
        el.style.position = "fixed";
        el.style.top = "0";
        el.style.left = "0";
        el.style.right = "0";
        el.style.zIndex = "999";
      });
      const geometry = await locator.evaluate((el) => {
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
        originalGeometry.find((g) => g.width === width && g.region === region)
          ?.geometry,
      );
      await compare(region, await locator.screenshot());
      await locator.evaluate(
        (el, style) =>
          style === null
            ? el.removeAttribute("style")
            : el.setAttribute("style", style),
        old,
      );
    }
  });
}

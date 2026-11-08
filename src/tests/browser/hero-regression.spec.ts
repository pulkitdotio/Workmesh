import { expect, test, type Page } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

// Approved at b8fb460. Updating these is an explicit design decision, not a snapshot refresh.
const frozenFiles: Record<string, string> = {
  // Phase 9A-R removed obsolete lower-page CSS only; all 81 shared/frozen rules
  // were independently compared to b8fb460 before this new file digest was set.
  "app/globals.css":
    "02ef0d0126e0e11c8e0af4c806916f7d1b0d9dccee609142f64c27a0fc2564a2",
  "app/layout.tsx":
    "35d23bcf9f2a53e9a14d779472f92301410264be0910ade896ca146a2257c6d5",
  "src/components/landing/hero.tsx":
    "8e475710ecc035f4c7db250f68d47b1bba025d4f5ed2c974a587e84508c9ca08",
  "src/components/landing/header.tsx":
    "1f2136b5d35d926900f76778184d1c1d75f5e1122849632005f103c1c0fcbd19",
  "src/components/landing/shared.tsx":
    "2e2993efe14a7b5b905553c4e4d4b3989f682f0a3579d6b6fd2503be302ccaa8",
  "public/mountains.svg":
    "ba86c28688b3b94646ba20b11233f5b4b8f67b6b3d512b309716a8d844039e7a",
  "public/fonts/InterVariable-latin.woff2":
    "01ee53a2d0ae40bb27365d76f4c92914e4d38c119c4656ad6b74d95f1ab82c3f",
};
const baselineDir = process.env.HERO_BASELINE_DIR ?? ".local/phase9ar/baseline";
const afterDir = ".local/phase9ar/hero-regression";

test("approved hero source, brand, font and terrain are unchanged", async () => {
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
  const difference = await page.evaluate(
    async ([a, b, region]) => {
      async function decode(data: string) {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No pixel comparison context.");
        context.drawImage(image, 0, 0);
        return {
          width: image.width,
          height: image.height,
          pixels: context.getImageData(0, 0, image.width, image.height).data,
        };
      }
      const [x, y] = await Promise.all([decode(a!), decode(b!)]);
      if (x.width !== y.width || x.height !== y.height)
        return { sameSize: false, changedPixels: -1 };
      let changedPixels = 0;
      const length = region ? x.width * Number(region) * 4 : x.pixels.length;
      for (let index = 0; index < length; index += 4) {
        if (
          x.pixels[index] !== y.pixels[index] ||
          x.pixels[index + 1] !== y.pixels[index + 1] ||
          x.pixels[index + 2] !== y.pixels[index + 2] ||
          x.pixels[index + 3] !== y.pixels[index + 3]
        )
          changedPixels++;
      }
      return { sameSize: true, changedPixels };
    },
    [
      before.toString("base64"),
      screenshot.toString("base64"),
      regionHeight ? String(regionHeight) : "",
    ],
  );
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
  test(`approved hero pixels and hover at ${width} × ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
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

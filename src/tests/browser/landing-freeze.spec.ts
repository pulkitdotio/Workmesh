import { expect, test } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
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
  test(`approved entire landing is pixel-identical at ${width} × ${height}`, async ({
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
    const result = await page.evaluate(
      async ([a, b]) => {
        async function decode(base64: string) {
          const img = new Image();
          img.src = `data:image/png;base64,${base64}`;
          await img.decode();
          const canvas = new OffscreenCanvas(img.width, img.height);
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("No pixel context");
          ctx.drawImage(img, 0, 0);
          return {
            width: img.width,
            height: img.height,
            pixels: ctx.getImageData(0, 0, img.width, img.height).data,
          };
        }
        const [x, y] = await Promise.all([decode(a!), decode(b!)]);
        if (x.width !== y.width || x.height !== y.height)
          return { sameSize: false, changedPixels: -1 };
        let changedPixels = 0;
        for (let index = 0; index < x.pixels.length; index += 4)
          if (
            x.pixels[index] !== y.pixels[index] ||
            x.pixels[index + 1] !== y.pixels[index + 1] ||
            x.pixels[index + 2] !== y.pixels[index + 2] ||
            x.pixels[index + 3] !== y.pixels[index + 3]
          )
            changedPixels++;
        return { sameSize: true, changedPixels };
      },
      [(await readFile(file)).toString("base64"), current.toString("base64")],
    );
    expect(result).toEqual({ sameSize: true, changedPixels: 0 });
  });
}

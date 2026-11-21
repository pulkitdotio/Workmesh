import type { Page } from "@playwright/test";

// Motion has a separate frame-stability regression. Static goldens use a fresh
// text raster, avoiding Chromium's load-dependent animated glyph texture cache.
export async function freezeHeadlineForScreenshot(page: Page) {
  await page.addStyleTag({
    content:
      ".hero-word { animation: none !important; will-change: auto !important; }",
  });
}

// Recreate the historical wordmark text while comparing pre-rename pixels.
export async function restoreHistoricalLandingWordmark(page: Page) {
  await page
    .locator(
      ".landing-header .brand, .seascape-footer .brand, .seascape-footer-copyright",
    )
    .evaluateAll((elements) => {
      for (const element of elements) {
        for (const node of element.childNodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            node.textContent = node.textContent!.replace(
              "Workmesh",
              "AI Work OS",
            );
          }
        }
      }
    });
}

// Owner-requested auth CTAs replace the original hero action pair. Preserve the
// original goldens and compare every pixel outside that pair and its hover shadow.
// Bounds were measured before editing; fonts, CSS, header and terrain stay frozen.
const authActionRegions: Record<
  number,
  { x: number; y: number; width: number; height: number }
> = {
  1440: { x: 492, y: 403, width: 456, height: 108 },
  1280: { x: 412, y: 376, width: 456, height: 108 },
  768: { x: 156, y: 403, width: 456, height: 108 },
  390: { x: 22, y: 383, width: 346, height: 102 },
  360: { x: 7, y: 377, width: 346, height: 102 },
};

export async function pixelDifference(
  page: Page,
  reference: Buffer,
  current: Buffer,
  options: {
    ignoreAuthActions?: boolean;
    regionHeight?: number;
    tolerateActionRasterRounding?: boolean;
  } = {},
) {
  const roundingRegion = options.tolerateActionRasterRounding
    ? await page.locator(".hero-actions").boundingBox()
    : undefined;
  const ignored = options.ignoreAuthActions
    ? authActionRegions[page.viewportSize()!.width]
    : undefined;
  if (options.ignoreAuthActions && !ignored)
    throw new Error("No approved CTA change region for this viewport");
  return page.evaluate(
    async ({ a, b, ignored, regionHeight, roundingRegion }) => {
      async function decode(value: string) {
        const img = new Image();
        img.src = `data:image/png;base64,${value}`;
        await img.decode();
        const canvas = new OffscreenCanvas(img.width, img.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No pixel context");
        context.drawImage(img, 0, 0);
        return {
          width: img.width,
          height: img.height,
          pixels: context.getImageData(0, 0, img.width, img.height).data,
        };
      }
      const [x, y] = await Promise.all([decode(a!), decode(b!)]);
      if (x.width !== y.width || x.height !== y.height)
        return { sameSize: false, changedPixels: -1 };
      let changedPixels = 0;
      const length = regionHeight
        ? x.width * regionHeight * 4
        : x.pixels.length;
      for (let i = 0; i < length; i += 4) {
        const column = (i / 4) % x.width;
        const row = Math.floor(i / 4 / x.width);
        if (
          ignored &&
          column >= ignored.x &&
          column < ignored.x + ignored.width &&
          row >= ignored.y &&
          row < ignored.y + ignored.height
        )
          continue;
        // Opacity entrances can retain 1–2/255 compositor rounding on button
        // edges. Keep every other pixel exact, including the headline/artwork.
        if (
          roundingRegion &&
          column >= roundingRegion.x - 16 &&
          column < roundingRegion.x + roundingRegion.width + 16 &&
          row >= roundingRegion.y - 16 &&
          row < roundingRegion.y + roundingRegion.height + 16 &&
          [0, 1, 2, 3].every(
            (channel) =>
              Math.abs(x.pixels[i + channel]! - y.pixels[i + channel]!) <= 2,
          )
        )
          continue;
        if (
          x.pixels[i] !== y.pixels[i] ||
          x.pixels[i + 1] !== y.pixels[i + 1] ||
          x.pixels[i + 2] !== y.pixels[i + 2] ||
          x.pixels[i + 3] !== y.pixels[i + 3]
        )
          changedPixels++;
      }
      return { sameSize: true, changedPixels };
    },
    {
      a: reference.toString("base64"),
      b: current.toString("base64"),
      ignored,
      regionHeight: options.regionHeight,
      roundingRegion,
    },
  );
}

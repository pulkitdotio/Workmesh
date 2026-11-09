import type { Page } from "@playwright/test";

export async function pixelDifference(
  page: Page,
  reference: Buffer,
  current: Buffer,
) {
  return page.evaluate(
    async ([a, b]) => {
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
      for (let i = 0; i < x.pixels.length; i += 4)
        if (
          x.pixels[i] !== y.pixels[i] ||
          x.pixels[i + 1] !== y.pixels[i + 1] ||
          x.pixels[i + 2] !== y.pixels[i + 2] ||
          x.pixels[i + 3] !== y.pixels[i + 3]
        )
          changedPixels++;
      return { sameSize: true, changedPixels };
    },
    [reference.toString("base64"), current.toString("base64")],
  );
}

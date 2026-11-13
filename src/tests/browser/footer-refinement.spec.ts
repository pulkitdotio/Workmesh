import { expect, test, type Locator } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const captures = ".local/footer-refinement/interaction";

async function lines(label: Locator) {
  return label.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const read = (pseudo: string) => {
      const s = getComputedStyle(el, pseudo);
      return {
        opacity: Number(s.opacity),
        y: new DOMMatrix(s.transform).m42,
        width: Number.parseFloat(s.width) / box.width,
        left: Number.parseFloat(s.left) / box.width,
        top: Number.parseFloat(s.top),
        height: s.height,
        duration: s.transitionDuration,
        delay: s.transitionDelay,
        easing: s.transitionTimingFunction,
        properties: s.transitionProperty,
      };
    };
    return [read("::before"), read("::after")] as const;
  });
}

test("compact footer keeps the complete sailboat and usable links at required widths", async ({
  page,
}) => {
  for (const [width, height] of [
    [1672, 941],
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
    [360, 800],
    [320, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const footer = page.locator("footer");
    await footer.evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
    await footer
      .locator("img")
      .evaluate((image: HTMLImageElement) => image.decode());
    const geometry = await footer.evaluate((el) => {
      const f = el.getBoundingClientRect();
      const image = el.querySelector("img")!.getBoundingClientRect();
      // Bounds of the recognizable boat (mast, rigging, sail and hull) in the
      // protected original 1672x941 asset; CSS crops may remove excess water.
      return {
        total:
          f.height +
          document.querySelector(".footer-transition")!.getBoundingClientRect()
            .height,
        boat: {
          left: image.left + (image.width * 1240) / 1672 - f.left,
          right: image.left + (image.width * 1410) / 1672 - f.left,
          top: image.top + (image.height * 640) / 941 - f.top,
          bottom: image.top + (image.height * 832) / 941 - f.top,
        },
        height: f.height,
        targets: [...el.querySelectorAll("a")].map((a) => ({
          width: a.getBoundingClientRect().width,
          height: a.getBoundingClientRect().height,
        })),
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(
      geometry.total,
      `${width}px ending fits one reference viewport`,
    ).toBeLessThanOrEqual(height);
    expect(geometry.boat.left).toBeGreaterThanOrEqual(0);
    expect(geometry.boat.right).toBeLessThanOrEqual(width);
    expect(geometry.boat.top).toBeGreaterThanOrEqual(0);
    expect(geometry.boat.bottom).toBeLessThan(geometry.height - 20);
    expect(geometry.overflow).toBe(false);
    for (const target of geometry.targets) {
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test("Portfolio hover matches Codrops seventh example and reverses with its original stagger", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const link = page.locator('footer a[href="#product"]');
  const label = link.locator(".footer-link-label");
  await link.evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  await page.mouse.move(0, 0);
  await mkdir(captures, { recursive: true });
  await expect
    .poll(async () => (await lines(label)).map((l) => l.opacity))
    .toEqual([0, 0]);
  const idle = await lines(label);
  expect(idle.map((l) => l.y)).toEqual([3, 3]);
  expect(idle.map((l) => l.delay)).toEqual(["0.1s", "0s"]);
  await link.screenshot({ path: `${captures}/rest.png` });
  await link.hover();
  await expect
    .poll(async () => (await lines(label)).map((l) => l.opacity))
    .toEqual([1, 1]);
  // Opacity may round to 1 a frame before the transform finishes. Observe the
  // actual transition lifecycle before asserting the exact settled position.
  await expect
    .poll(() =>
      label.evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .some((a) => a.playState === "running"),
      ),
    )
    .toBe(false);
  const hover = await lines(label);
  expect(hover[0].width).toBeCloseTo(1, 2);
  expect(hover[1].width).toBeCloseTo(0.7, 2);
  expect(hover[1].left).toBeCloseTo(0.15, 2);
  expect(hover[1].top - hover[0].top).toBe(4);
  expect(hover.map((l) => l.height)).toEqual(["1px", "1px"]);
  expect(hover.map((l) => l.y)).toEqual([0, 0]);
  expect(hover.map((l) => l.duration)).toEqual(["0.3s", "0.3s"]);
  expect(hover.map((l) => l.delay)).toEqual(["0s", "0.1s"]);
  expect(hover.map((l) => l.easing)).toEqual(
    Array(2).fill("cubic-bezier(0.2, 0, 0.3, 1)"),
  );
  expect(hover.map((l) => l.properties)).toEqual(
    Array(2).fill("transform, opacity"),
  );
  await expect(link).toHaveCSS("text-decoration-line", "none");
  await link.screenshot({ path: `${captures}/hover.png` });
  await page.mouse.move(0, 0);
  await expect
    .poll(async () => (await lines(label)).map((l) => l.opacity))
    .toEqual([0, 0]);
  const exit = await lines(label);
  expect(exit.map((l) => l.delay)).toEqual(["0.1s", "0s"]);
  expect(exit.map((l) => l.easing)).toEqual(
    Array(2).fill("cubic-bezier(0.2, 1, 0.8, 1)"),
  );
  // Retarget an unfinished entry, then re-enter: CSS transitions remain usable.
  await link.hover();
  await page.waitForTimeout(50);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(50);
  await link.hover();
  await expect
    .poll(async () => (await lines(label)).map((l) => l.opacity))
    .toEqual([1, 1]);
});

test("keyboard and reduced-motion users get immediate lines and a strong focus outline", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".seascape-footer-brand > a").focus();
  await page.keyboard.press("Tab");
  const link = page.locator('footer a[href="#product"]');
  const label = link.locator(".footer-link-label");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  expect((await lines(label)).map((l) => [l.opacity, l.y, l.duration])).toEqual(
    [
      [1, 0, "0s"],
      [1, 0, "0s"],
    ],
  );
  await mkdir(captures, { recursive: true });
  const focusBox = await link.boundingBox();
  if (!focusBox) throw new Error("Focused footer link must be visible");
  await page.screenshot({
    path: `${captures}/focus.png`,
    clip: {
      x: focusBox.x - 12,
      y: focusBox.y - 12,
      width: focusBox.width + 24,
      height: focusBox.height + 24,
    },
  });
  await link.evaluate((el) => (el as HTMLElement).blur());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await link.hover();
  expect((await lines(label)).map((l) => [l.opacity, l.y, l.duration])).toEqual(
    [
      [1, 0, "0s"],
      [1, 0, "0s"],
    ],
  );
  await link.screenshot({ path: `${captures}/reduced-motion.png` });
  await page.mouse.move(0, 0);
  expect((await lines(label)).map((l) => [l.opacity, l.y, l.duration])).toEqual(
    [
      [0, 0, "0s"],
      [0, 0, "0s"],
    ],
  );
});

test("touch navigation works without hover", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:3000/");
  expect(
    await page.evaluate(
      () => matchMedia("(hover: hover) and (pointer: fine)").matches,
    ),
  ).toBe(false);
  await page.locator('footer a[href="/login"]').tap();
  await expect(
    page.getByRole("heading", { name: "Sign in to AI Work OS", exact: true }),
  ).toBeVisible();
  await context.close();
});

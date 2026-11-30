import { expect, test, type Locator } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const captures = ".local/footer-balance/interaction";
async function fadingState(label: Locator) {
  return label.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      size: s.backgroundSize,
      image: s.backgroundImage,
      position: s.backgroundPosition,
      repeat: s.backgroundRepeat,
      duration: s.transitionDuration,
      properties: s.transitionProperty,
      easing: s.transitionTimingFunction,
      before: getComputedStyle(el, "::before").content,
      after: getComputedStyle(el, "::after").content,
    };
  });
}
async function settled(label: Locator) {
  await expect
    .poll(() =>
      label.evaluate((el) =>
        el.getAnimations().some((a) => a.playState === "running"),
      ),
    )
    .toBe(false);
}
test("balanced footer keeps the complete sailboat and usable links at required widths", async ({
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
    await page.evaluate(() =>
      scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    await footer
      .locator("img")
      .evaluate((image: HTMLImageElement) => image.decode());
    const geometry = await footer.evaluate((el) => {
      const f = el.getBoundingClientRect();
      const image = el.querySelector("img")!.getBoundingClientRect();
      // Bounds of the recognizable boat (mast, rigging, sail and hull) in the
      // protected original 1672x941 asset; CSS crops may remove excess water.
      return {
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
    expect(geometry.height).toBeGreaterThanOrEqual(width > 700 ? 580 : 610);
    expect(height - geometry.height).toBeCloseTo(
      Math.min(48, Math.max(20, height * 0.04)),
      0,
    );
    expect(await page.locator(".landing-dark").evaluate((el) =>
      getComputedStyle(el, "::after").backgroundImage,
    )).toContain("linear-gradient");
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

test("first The Fading example uses the supplied centered gradient on hover and exit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const link = page.locator('footer a[href="#product"]'),
    label = link.locator(".footer-link-label");
  await page.evaluate(() =>
    scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await page.mouse.move(0, 0);
  await mkdir(captures, { recursive: true });
  const idle = await fadingState(label);
  expect(idle.size).toBe("0px 3px");
  expect(idle.position).toBe("50% 100%");
  expect(idle.repeat).toBe("no-repeat");
  expect(idle.before).toBe("none");
  expect(idle.after).toBe("none");
  expect(idle.image).toContain("linear-gradient(90deg");
  expect(idle.image).toContain("rgba(0, 0, 0, 0)");
  await link.screenshot({ path: captures + "/rest.png" });
  await link.hover();
  await settled(label);
  const hover = await fadingState(label);
  expect(hover.size).toBe("100% 3px");
  expect(hover.duration).toBe("0.5s");
  expect(hover.properties).toBe("background-size");
  expect(hover.easing).toBe("ease");
  await expect(link).toHaveCSS("text-decoration-line", "none");
  await link.screenshot({ path: captures + "/hover.png" });
  await page.mouse.move(0, 0);
  await settled(label);
  expect((await fadingState(label)).size).toBe("0px 3px");
  await link.hover();
  await page.waitForTimeout(100);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(100);
  await link.hover();
  await settled(label);
  expect((await fadingState(label)).size).toBe("100% 3px");
});
test("keyboard and reduced-motion users get immediate Fading feedback and the focus outline", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".seascape-footer-brand > a").focus();
  await page.keyboard.press("Tab");
  const link = page.locator('footer a[href="#product"]'),
    label = link.locator(".footer-link-label");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  expect((await fadingState(label)).size).toBe("100% 3px");
  expect((await fadingState(label)).duration).toBe("0s");
  await mkdir(captures, { recursive: true });
  const box = await link.boundingBox();
  if (!box) throw Error("Focused link must be visible");
  await page.screenshot({
    path: captures + "/focus.png",
    clip: {
      x: box.x - 12,
      y: box.y - 12,
      width: box.width + 24,
      height: box.height + 24,
    },
  });
  await link.evaluate((el) => (el as HTMLElement).blur());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await link.hover();
  expect((await fadingState(label)).size).toBe("100% 3px");
  expect((await fadingState(label)).duration).toBe("0s");
  await link.screenshot({ path: captures + "/reduced-motion.png" });
  await page.mouse.move(0, 0);
  expect((await fadingState(label)).size).toBe("0px 3px");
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
  await page.evaluate(() =>
    scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await page.locator('footer a[href="/login"]').tap();
  await expect(
    page.getByRole("heading", { name: "Sign in to Workmesh", exact: true }),
  ).toBeVisible();
  await context.close();
});

test("gradient foreground uncovers a stationary footer in both directions", async ({
  page,
}) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [800, 450],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const samples = [];
    for (const fraction of [0.22, 0.65, 0.22]) {
      samples.push(
        await page.evaluate(async (fraction) => {
          const cover = document.querySelector<HTMLElement>(".landing-dark")!;
          const footer = document.querySelector("footer")!;
          const edge = scrollY + cover.getBoundingClientRect().bottom;
          scrollTo({
            top:
              edge -
              innerHeight +
              fraction * Math.min(footer.offsetHeight, innerHeight),
            behavior: "instant",
          });
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
          const bottom = cover.getBoundingClientRect().bottom;
          const inside = (x: number, y: number) =>
            document.elementFromPoint(x, y);
          return {
            bottom,
            footerTop: footer.getBoundingClientRect().top,
            darkCenter: cover.contains(inside(innerWidth / 2, bottom - 8)),
            coveredCorner: cover.contains(inside(2, bottom - 8)),
            revealed: footer.contains(inside(innerWidth / 2, bottom + 8)),
          };
        }, fraction),
      );
    }
    const [first, middle, back] = samples;
    expect(first!.footerTop).toBeCloseTo(middle!.footerTop, 0);
    expect(middle!.bottom).toBeLessThan(first!.bottom - 100);
    expect(back!.bottom).toBeCloseTo(first!.bottom, 0);
    for (const sample of samples) {
      expect(sample.darkCenter && sample.coveredCorner && sample.revealed).toBe(
        true,
      );
    }
    await page.evaluate(() =>
      scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      }),
    );
    expect(
      await page
        .locator("footer")
        .evaluate((el) => el.getBoundingClientRect().bottom),
    ).toBeCloseTo(height, 0);
  }
});

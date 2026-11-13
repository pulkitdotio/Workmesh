import { expect, test } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`headline has no finishing drift and fades follow immediately at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const samples = await page.locator(".hero-word").evaluateAll((words) =>
      words.map((el) => {
        const animation = el.getAnimations()[0]!;
        const timing = animation.effect!.getTiming();
        animation.pause();
        return [0.75, 0.85, 0.95, 1, 1.2].map((progress) => {
          animation.currentTime =
            (timing.delay ?? 0) + Number(timing.duration) * progress;
          const style = getComputedStyle(el),
            rect = el.getBoundingClientRect();
          return {
            x: rect.x,
            y: rect.y,
            filter: style.filter,
            transform: style.transform,
          };
        });
      }),
    );
    expect(samples).toHaveLength(6);
    for (const word of samples)
      for (const frame of word) expect(frame).toEqual(word[0]);
    await page.evaluate(() =>
      document.getAnimations().forEach((a) => {
        a.pause();
        a.currentTime = 1575;
      }),
    );
    const settled = await page.locator("h1").screenshot();
    await page.evaluate(() =>
      document.getAnimations().forEach((a) => {
        a.pause();
        a.currentTime = 1600;
      }),
    );
    for (const selector of [".hero-subtitle", ".hero-actions"]) {
      expect(
        await page
          .locator(selector)
          .evaluate((el) => +getComputedStyle(el).opacity),
      ).toBeGreaterThan(0);
    }
    await page.evaluate(() =>
      document.getAnimations().forEach((a) => {
        a.pause();
        a.currentTime = 2600;
      }),
    );
    expect((await page.locator("h1").screenshot()).equals(settled)).toBe(true);
  });
}

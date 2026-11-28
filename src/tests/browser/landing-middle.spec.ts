import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { proposalSource } from "../../components/landing/fixtures";

test("the linked source reproduces the product contract", () => {
  expect(readFileSync("API_CONTRACT.md", "utf8")).toContain(proposalSource);
});

for (const width of [1920, 1672, 1440, 1280, 1024, 768, 720, 390, 360, 320]) {
  test(`project evidence and usable layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 720 ? 450 : 900 });
    await page.goto("/");
    await expect(page.locator(".wm-fact h3")).toHaveText([
      "Owners",
      "Timing",
      "Progress",
      "Handoffs",
    ]);
    await expect(page.locator(".landing-dark")).not.toContainText(
      /\b(?:Nov|RK|JM|AL)\b|Onboarding launch|Example project/,
    );
    await expect(page.locator(".wm-path > p")).toContainText(
      /prerequisite runs late.*directly.*downstream/,
    );
    const ring = await page.locator(".wm-path-art svg").evaluate((el) => {
      const label = el.querySelector("text")!.getBBox(),
        pill = el.querySelector("rect")!.getBBox();
      return {
        left: label.x - pill.x,
        right: pill.x + pill.width - label.x - label.width,
        vertical: Math.abs(
          label.y + label.height / 2 - pill.y - pill.height / 2,
        ),
      };
    });
    expect(Math.min(ring.left, ring.right)).toBeGreaterThan(12);
    expect(ring.vertical).toBeLessThan(4);
    await expect(page.locator(".wm-stage-note").nth(1)).toContainText(
      /AI drafts.*owner or admin/,
    );
    await expect(page.locator(".wm-stage-note").last()).toContainText(
      /Approval creates.*Rejection closes.*without creating work/,
    );
    await expect(page.locator(".wm-answer > p")).toContainText(
      "until an owner or admin approves",
    );
    await expect(page.locator("#sample-source blockquote")).toHaveText(
      proposalSource,
    );
    await expect(page.locator("#team-work")).toContainText("Handoff");
    await expect(page.locator(".wm-history")).toContainText("audit trail");
    await expect(page.locator(".wm-invite a")).toHaveCount(2);
    await expect(page.locator(".wm-invite a").first()).toHaveAttribute(
      "href",
      "/signup",
    );
    await expect(page.locator(".wm-invite a").last()).toHaveAttribute(
      "href",
      "/login",
    );
    await page.locator(".wm-answer a").click();
    await expect(page.locator("#sample-source")).toBeFocused();
    const overflow = await page
      .locator(".wm-panel,.wm-fact-face,.wm-stage-note")
      .evaluateAll((panes) =>
        panes.flatMap((pane) => {
          const bounds = pane.getBoundingClientRect();
          const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
          const spills: string[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (
              !node.textContent?.trim() ||
              node.parentElement?.closest(".sr-only,svg")
            )
              continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const box of range.getClientRects()) {
              if (
                box.width &&
                (box.right > bounds.right + 2 ||
                  box.left < bounds.left - 2 ||
                  box.bottom > bounds.bottom + 2 ||
                  box.top < bounds.top - 2)
              )
                spills.push(node.textContent);
            }
          }
          return spills;
        }),
      );
    expect(overflow).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width <= 760) {
      const items = await page
        .locator(".wm-stage")
        .evaluateAll((es) => es.map((e) => e.getBoundingClientRect().toJSON()));
      expect(items[1]!.top).toBeGreaterThanOrEqual(items[0]!.bottom - 1);
      await expect(page.locator(".wm-stage-pin")).toHaveCSS(
        "position",
        "static",
      );
    }
  });
}

test("desktop stage motion tracks scroll in both directions and releases at the end", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const track = page.locator(".wm-stage-track");
  async function sample(progress: number) {
    await track.evaluate(
      (el, p) =>
        scrollTo({
          top:
            scrollY +
            el.getBoundingClientRect().top +
            (el.clientHeight - innerHeight) * p,
          behavior: "instant",
        }),
      progress,
    );
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    return page
      .locator(".wm-frame")
      .first()
      .evaluate((el) => getComputedStyle(el).transform);
  }
  const first = await sample(0.2);
  const next = await sample(0.65);
  expect(next).not.toBe(first);
  expect(await sample(0.2)).toBe(first);
  await expect(page.locator(".wm-stage-pin")).toHaveCSS("position", "sticky");
  await page
    .locator("#execution-heading")
    .evaluate((el) =>
      el.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  await expect(page.locator(".wm-stage-pin")).not.toBeInViewport();
});

test("reduced motion uses readable in-flow stages and immediate keyboard focus", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".wm-stage-pin")).toHaveCSS("position", "static");
  for (const link of await page.locator(".landing-dark a").all()) {
    await link.focus();
    await expect(link).toHaveCSS("outline-style", "solid");
    await expect(link).toHaveCSS("transition-duration", "0s");
  }
  expect(
    await page
      .locator(".landing-dark")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
});

test("overview cards slide from opposite sides and the statement brightens in reading order", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  const statement = page.locator(".wm-statement");
  async function position(selector: string, viewportFraction: number) {
    await page
      .locator(selector)
      .first()
      .evaluate(
        (el, f) =>
          scrollTo({
            top: scrollY + el.getBoundingClientRect().top - innerHeight * f,
            behavior: "instant",
          }),
        viewportFraction,
      );
  }
  await position(".wm-statement", 0.56);
  await expect
    .poll(() =>
      statement
        .locator(".wm-letter")
        .first()
        .evaluate((el) => Number(getComputedStyle(el).opacity)),
    )
    .toBeGreaterThan(0.95);
  await expect
    .poll(() =>
      statement
        .locator(".wm-letter")
        .last()
        .evaluate((el) => Number(getComputedStyle(el).opacity)),
    )
    .toBeLessThan(0.2);
  const translation = (i: number) =>
    page
      .locator(".wm-fact-face")
      .nth(i)
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  await position(".wm-fact", 0.86);
  await expect.poll(() => translation(0)).toBeLessThan(-100);
  await expect.poll(() => translation(1)).toBeGreaterThan(100);
  await position(".wm-fact", 0.1);
  await expect.poll(() => translation(0)).toBeCloseTo(0, 0);
  await position(".wm-fact", 0.86);
  await expect.poll(() => translation(0)).toBeLessThan(-100);
});

test("the first and last stages occupy the panel at its pin boundaries", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  for (const index of [0, 2]) {
    await page.locator(".wm-stage-track").evaluate((el, i) => {
      const pin = el.querySelector(".wm-stage-pin")!;
      scrollTo({
        top:
          scrollY +
          el.getBoundingClientRect().top +
          (i === 2 ? el.clientHeight - pin.clientHeight : 0),
        behavior: "instant",
      });
    }, index);
    await expect
      .poll(() =>
        page
          .locator(".wm-stage")
          .nth(index)
          .evaluate((el) => {
            const pin = el.parentElement!.getBoundingClientRect();
            const midpoint = pin.top + pin.height / 2;
            return Math.max(
              ...[".wm-stage-note", ".wm-frame"].map((selector) => {
                const r = el.querySelector(selector)!.getBoundingClientRect();
                return Math.abs(r.top + r.height / 2 - midpoint);
              }),
            );
          }),
      )
      .toBeLessThan(8);
  }
});

test("Lenis handles wheel input in the middle and releases it for reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#product");
  await expect(page.locator("html")).toHaveClass(/\blenis\b/);
  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, 430);
  await expect(page.locator("html")).toHaveClass(/lenis-smooth/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("html")).not.toHaveClass(/\blenis\b/);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("html")).toHaveClass(/\blenis\b/);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect(page.locator("html")).not.toHaveClass(/\blenis\b/);
});

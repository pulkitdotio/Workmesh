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
    await expect(page.locator(".wm-path-art textPath")).toHaveText([
      "Owner",
      "Deadline",
      "Status",
    ]);
    await expect(page.locator(".wm-stage-shelf").first()).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
    await expect(page.locator(".wm-stage-pin")).toHaveCSS(
      "background-image",
      "none",
    );
    for (const frame of await page.locator(".wm-frame").all()) {
      await expect(frame).toHaveCSS("border-top-width", "1px");
      await expect(frame).toHaveCSS(
        "border-top-color",
        "rgba(255, 255, 255, 0.36)",
      );
    }
    const ring = await page.locator(".wm-path-art svg").evaluate((el) => {
      const label = el
          .querySelector<SVGTextElement>(".wm-ring-center")!
          .getBBox(),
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
  const panel = page.locator(".wm-stage-pin");
  expect(await panel.evaluate((el) => el.clientHeight)).toBe(900);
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

test("Execution has a spaced, reversible fade after the wheel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const lead = page.locator(".wm-execution-lead");
  const gap = await lead.evaluate(
    (el) =>
      el.getBoundingClientRect().top -
      document.querySelector(".wm-stage-track")!.getBoundingClientRect().bottom,
  );
  expect(gap).toBeGreaterThan(175);
  expect(gap).toBeLessThan(225);
  async function enter(fraction: number) {
    await lead.evaluate(
      (el, fraction) =>
        scrollTo({
          top:
            scrollY + el.getBoundingClientRect().top - innerHeight * fraction,
          behavior: "instant",
        }),
      fraction,
    );
  }
  const opacity = () =>
    lead.evaluate((el) => Number(getComputedStyle(el).opacity));
  const shadeY = () =>
    lead
      .locator(".wm-execution-shade")
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
  await enter(0.85);
  await expect.poll(opacity).toBe(0);
  await enter(0.55);
  await expect.poll(opacity).toBeCloseTo(0.56, 1);
  const midSweep = await shadeY();
  await enter(0.15);
  await expect.poll(opacity).toBe(1);
  await expect.poll(shadeY).toBeGreaterThan(midSweep + 80);
  await enter(0.55);
  await expect.poll(opacity).toBeCloseTo(0.56, 1);
  await expect.poll(shadeY).toBeCloseTo(midSweep, -1);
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

test("a reverse wheel gesture cancels pending forward travel", async ({
  page,
}) => {
  await page.goto("/#how-it-works");
  await expect(page.locator("html")).toHaveClass(/\blenis\b/);
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, 1000);
  await expect(page.locator("html")).toHaveClass(/lenis-smooth/);
  // Record the position at receipt, before the controller handles the reversal.
  const reversedAt = page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        window.addEventListener("wheel", () => resolve(scrollY), {
          once: true,
          capture: true,
        }),
      ),
  );
  await page.mouse.wheel(0, -100);
  const start = await reversedAt;
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeLessThan(start - 15);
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
});

test("an upward wheel gesture continues from the statement into the hero", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\blenis\b/);
  await page.locator(".wm-statement").evaluate((el) =>
    scrollTo({
      top: scrollY + el.getBoundingClientRect().top - 500,
      behavior: "instant",
    }),
  );
  await page.mouse.move(720, 570);
  const region = () =>
    page.evaluate(() =>
      document
        .elementFromPoint(720, 570)
        ?.closest(".hero, .landing-dark")
        ?.classList.contains("hero"),
    );
  expect(await region()).toBe(false);
  await page.mouse.wheel(0, -550);
  await expect.poll(region).toBe(true);
  await page.mouse.wheel(0, -550);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.mouse.wheel(0, 140);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(84);
});

test("footer wheel input keeps the landing scroll speed in either direction", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\blenis\b/);
  await page.evaluate(() =>
    scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await page.mouse.move(720, 760);
  expect(
    await page.evaluate(
      () => !!document.elementFromPoint(720, 760)?.closest("footer"),
    ),
  ).toBe(true);
  const bottom = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, -260);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(bottom - 156);
  await page.mouse.wheel(0, 260);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(bottom);
});

test("discussion pairs alternate and the citation and history artwork animate on entry", async ({
  page,
}) => {
  await page.goto("/#features");
  const art = page.locator(".wm-thread-tiles");
  await art.scrollIntoViewIfNeeded();
  await expect(art).toHaveAttribute("data-in-view", "");
  const inks = art.locator(".wm-tile-ink");
  await expect(inks).toHaveCount(4);
  // Inspect both halves of the loop without depending on wall-clock scheduling.
  const values = await inks.evaluateAll((els) =>
    [0, 1900].map((time) =>
      els.map((el) => {
        const animation = el.getAnimations()[0]!;
        animation.pause();
        animation.currentTime = time;
        return Number(getComputedStyle(el).opacity);
      }),
    ),
  );
  expect(values).toEqual([
    [1, 0, 0, 1],
    [0, 1, 1, 0],
  ]);
  await page.locator(".wm-answer").scrollIntoViewIfNeeded();
  await expect(page.locator(".wm-answer mark")).toHaveCSS(
    "animation-name",
    "wm-highlight-pass",
  );
  await page.locator(".wm-log").scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      page
        .locator(".wm-log ol")
        .evaluate((el) => getComputedStyle(el, "::before").animationName),
    )
    .toBe("wm-history-trace");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(inks.first()).toHaveCSS("animation-name", "none");
  await expect(page.locator(".wm-answer mark")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator(".wm-execution-shade")).toBeHidden();
});

test("Execution lights follow the pointer and the Task ring turns clockwise", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const card = page.locator(".wm-path");
  await card.locator("h3").hover();
  await expect
    .poll(() => card.evaluate((el) => getComputedStyle(el, "::before").opacity))
    .toBe("1");
  await expect
    .poll(() =>
      card.evaluate((el) =>
        (el as HTMLElement).style.getPropertyValue("--light-x"),
      ),
    )
    .toMatch(/px$/);
  await expect
    .poll(() =>
      card.evaluate((el) => getComputedStyle(el, "::after").animationName),
    )
    .toBe("wm-border-sweep");
  const ring = card.locator(".wm-ring-tracer");
  await card.locator(".wm-path-art").scrollIntoViewIfNeeded();
  await expect(ring).toHaveCSS("animation-direction", "normal");
  await expect(ring).toHaveCSS("animation-timing-function", "linear");
  await expect(ring).toHaveCSS("animation-iteration-count", "infinite");
  expect(
    await ring.evaluate((el) =>
      (el.getAnimations()[0]?.effect as KeyframeEffect)
        .getKeyframes()
        .map((frame) => frame.transform),
    ),
  ).toEqual(["rotate(0deg)", "rotate(360deg)"]);
  await expect(card.locator(".wm-task-shine")).toHaveCSS(
    "animation-name",
    "wm-pill-sweep",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(ring).toHaveCSS("animation-name", "none");
  await expect(card.locator(".wm-task-shine")).toHaveCSS(
    "animation-name",
    "none",
  );
});

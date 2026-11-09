import assert from "node:assert/strict";
import { expect as baseExpect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const expect = baseExpect.configure({ timeout: 15000 });
export async function verifyGraphGestures({
  p,
  url,
  touchPage,
  checks,
  dir,
}: {
  p: Page;
  url: string;
  touchPage: () => Promise<{ page: Page; close: () => Promise<void> }>;
  checks: string[];
  dir: string;
}) {
  await p.goto(url);
  await expect(p.locator(".react-flow__node").first()).toBeVisible();
  await p.locator(".aw-graph-canvas").scrollIntoViewIfNeeded();
  const pane = p.locator(".react-flow__pane");
  const box = await pane.boundingBox();
  assert.ok(box);
  const before = await p.locator(".react-flow__viewport").getAttribute("style");
  await p.mouse.move(box.x + 60, box.y + 60);
  await p.mouse.down();
  await p.mouse.move(box.x + 140, box.y + 100, { steps: 8 });
  await p.mouse.up();
  await expect
    .poll(() => p.locator(".react-flow__viewport").getAttribute("style"))
    .not.toBe(before);
  const zoomBefore = await p
    .locator(".react-flow__viewport")
    .getAttribute("style");
  await p.getByRole("button", { name: /^zoom in$/i }).click();
  await expect
    .poll(() => p.locator(".react-flow__viewport").getAttribute("style"))
    .not.toBe(zoomBefore);
  await p.getByRole("button", { name: /^fit view$/i }).click();
  await p
    .locator(".aw-graph-canvas")
    .screenshot({ path: dir + "/dependencies-canvas.png" });
  const audit = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    audit.violations.map((item) => item.id),
    [],
  );
  const context = await touchPage();
  const q = context.page;
  try {
    await q.goto(url);
    await expect(
      q.getByRole("button", { name: "Pan graph", exact: true }),
    ).toBeVisible();
    await expect(q.locator(".react-flow__node").first()).toBeVisible();
    await q.locator(".aw-graph-canvas").scrollIntoViewIfNeeded();
    const cdp = await q.context().newCDPSession(q);
    async function gesture(dx: number, dy: number) {
      const current = await q.locator(".react-flow__pane").boundingBox();
      assert.ok(current);
      const x = current.x + 60;
      const y = Math.max(60, Math.min(current.y + 120, 600));
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      for (let step = 1; step <= 8; step++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: x + (dx * step) / 8, y: y + (dy * step) / 8 }],
        });
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    }
    const scrollBefore = await q.evaluate(() => window.scrollY);
    await gesture(0, -100);
    await expect
      .poll(() => q.evaluate(() => window.scrollY))
      .toBeGreaterThan(scrollBefore);
    await q.getByRole("button", { name: "Pan graph", exact: true }).click();
    await q.locator(".aw-graph-canvas").scrollIntoViewIfNeeded();
    const transform = await q
      .locator(".react-flow__viewport")
      .getAttribute("style");
    await gesture(60, 20);
    await expect
      .poll(() => q.locator(".react-flow__viewport").getAttribute("style"))
      .not.toBe(transform);
    await q.getByRole("button", { name: "Stop panning", exact: true }).click();
    await expect(
      q.getByRole("button", { name: "Pan graph", exact: true }),
    ).toHaveAttribute("aria-pressed", "false");
    await q.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await q.screenshot({ path: dir + "/dependencies-touch-mobile.png" });
    await cdp.detach();
    checks.push(
      "Graph mouse pan/zoom/fit and axe pass; synthesized Chromium touch scrolls the page normally, then explicitly pans the graph and returns to scroll mode",
    );
  } finally {
    await context.close();
  }
}

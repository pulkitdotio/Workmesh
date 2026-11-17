import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { knowledgeExcerpt } from "../../components/landing/fixtures";

for (const width of [1672, 1440, 1280, 1024, 768, 390, 360, 320, 720]) {
  test(`middle product panes stay integrated and readable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 720 ? 450 : 900 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".landing-dark > section")).toHaveCount(5);
    const tasks = ["Backend API", "Frontend Integration", "QA", "Launch"];
    await expect(page.locator(".mm-proposal-list > li strong")).toHaveText(
      tasks,
    );
    await expect(page.locator(".mm-dependency-path h4")).toHaveText(tasks);
    await expect(
      page.locator(".mm-app-task-list tbody td:first-child strong"),
    ).toHaveText(tasks);
    await expect(page.locator(".mm-affected b")).toHaveText(tasks.slice(1));
    await expect(page.locator(".mm-answer-quotation blockquote")).toHaveText(
      knowledgeExcerpt,
    );
    await expect(page.locator("#sample-source mark")).toHaveText(
      knowledgeExcerpt,
    );
    await expect(page.locator(".mm-ending a").first()).toHaveAttribute(
      "href",
      "/signup",
    );
    await expect(page.locator(".mm-pending")).toHaveText("Pending review");
    await expect(page.locator(".mm-demo-label")).toHaveCount(1);
    await expect(page.locator(".mm-demo-label")).toContainText(
      "Synthetic project",
    );
    await expect(page.locator(".mm-knowledge-stage")).not.toContainText(
      /predictive|autonomous|99.9%|trusted by/i,
    );

    const geometry = await page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector(selector)!;
        const b = element.getBoundingClientRect();
        return {
          x: b.x,
          y: b.y,
          right: b.right,
          bottom: b.bottom,
          width: b.width,
          height: b.height,
          position: getComputedStyle(element).position,
        };
      };
      return {
        risk: box(".mm-risk-display"),
        graph: box(".mm-graph-window"),
        inspector: box(".mm-risk-inspector"),
        knowledge: box(".mm-knowledge-stage"),
        source: box(".mm-source-window"),
        answer: box(".mm-answer-panel"),
      };
    });
    for (const [outer, panes] of [
      [geometry.risk, [geometry.graph, geometry.inspector]],
      [geometry.knowledge, [geometry.source, geometry.answer]],
    ] as const) {
      for (const pane of panes) {
        expect(pane.position).not.toBe("absolute");
        expect(pane.x).toBeGreaterThanOrEqual(outer.x - 1);
        expect(pane.right).toBeLessThanOrEqual(outer.right + 1);
        expect(pane.y).toBeGreaterThanOrEqual(outer.y - 1);
        expect(pane.bottom).toBeLessThanOrEqual(outer.bottom + 1);
      }
      if (width > 980) {
        expect(Math.abs(panes[0].y - panes[1].y)).toBeLessThan(1);
        expect(Math.abs(panes[0].bottom - panes[1].bottom)).toBeLessThan(1);
        expect(panes[0].right).toBeLessThanOrEqual(panes[1].x + 1);
      }
    }
    if (width > 980) {
      expect(geometry.graph.width).toBeGreaterThan(geometry.inspector.width);
      const share =
        geometry.source.width / (geometry.source.width + geometry.answer.width);
      expect(share).toBeGreaterThanOrEqual(0.6);
      expect(share).toBeLessThanOrEqual(0.65);
    } else {
      expect(geometry.inspector.y).toBeGreaterThanOrEqual(
        geometry.graph.bottom - 1,
      );
      expect(geometry.source.y).toBeGreaterThanOrEqual(
        geometry.answer.bottom - 1,
      );
    }
    // Check rendered text inside its own pane, not just the document scrollbar.
    const spills = await page
      .locator(
        ".mm-graph-window,.mm-risk-inspector,.mm-source-window,.mm-answer-panel,.mm-project-window,.mm-discussion-window",
      )
      .evaluateAll((panes) =>
        panes.flatMap((pane) => {
          const bounds = pane.getBoundingClientRect();
          const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
          const spills: string[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (
              !node.textContent?.trim() ||
              node.parentElement?.closest(".sr-only")
            )
              continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const b of range.getClientRects()) {
              if (!b.width || !b.height) continue;
              if (
                b.left < bounds.left - 2 ||
                b.right > bounds.right + 2 ||
                b.top < bounds.top - 2 ||
                b.bottom > bounds.bottom + 2
              )
                spills.push(node.textContent.trim());
            }
          }
          return spills;
        }),
      );
    expect(spills).toEqual([]);
    const path = await page
      .locator(".mm-dependency-path > li")
      .evaluateAll((es) =>
        es.map((e) => {
          const b = e.getBoundingClientRect();
          return { x: b.x, y: b.y, right: b.right, bottom: b.bottom };
        }),
      );
    for (let i = 1; i < path.length; i++) {
      if (width <= 700) expect(path[i]!.y).toBeGreaterThan(path[i - 1]!.bottom);
      else expect(path[i]!.x).toBeGreaterThan(path[i - 1]!.right);
    }
    const removed = [
      "Projects, tasks and source documents in one workspace. Propose a plan, review it, then work through its dependencies together.",
      "Start with a brief. Review the proposed tasks and dependencies. Nothing becomes work until you approve it.",
      "A late prerequisite reaches beyond its own due date. Trace the path from the delayed task to the work that depends on it.",
      "Your workspace documents hold the context. Find the relevant passage and get an answer you can trace back to the words behind it.",
      "Work together in the same project. Give each task an owner, keep the discussion close, and see what needs to happen next.",
    ];
    for (const copy of removed)
      await expect(page.locator(".landing-dark")).not.toContainText(copy);
    await page.locator(".mm-citation").click();
    await expect(page).toHaveURL(/#sample-source$/);
    await expect(page.locator("#sample-source")).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const root = ".local/landing-refinement/browser-checks";
    await mkdir(root, { recursive: true });
    for (const id of [
      "product",
      "how-it-works",
      "features",
      "knowledge",
      "team-work",
    ]) {
      await page.evaluate(() => {
        history.replaceState(null, "", location.pathname);
        (document.activeElement as HTMLElement)?.blur();
      });
      await page
        .locator("#" + id)
        .screenshot({ path: `${root}/${id}-${width}.png` });
    }
  });
}

test("marketing motion stays optional and every real action has immediate keyboard focus", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const link of await page.locator(".landing-dark a:visible").all()) {
    await link.focus();
    await expect(link).toHaveCSS("outline-style", "solid");
    await expect(link).toHaveCSS("transition-duration", "0s");
  }
  const primary = page.locator(".mm-ending .mm-primary-link");
  await primary.hover();
  await expect(primary).toHaveCSS("transform", "none");
  expect(
    await page
      .locator(".landing-dark")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
});

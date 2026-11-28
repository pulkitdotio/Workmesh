import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { knowledgeExcerpt } from "../../components/landing/fixtures";

for (const width of [1920, 1672, 1440, 1280, 1024, 768, 390, 360, 320, 720]) {
  test(`middle examples retain their evidence and reflow at ${width}px`, async ({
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
    await expect(page.locator(".mm-dependency-path h3")).toHaveText(tasks);
    await expect(page.locator(".mm-schedule-task strong")).toHaveText(tasks);
    await expect(page.locator(".mm-risk-evidence")).toContainText(
      /due Nov 14.*in progress on Nov 15.*Frontend Integration.*QA and Launch/,
    );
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
    await expect(page.locator(".mm-pending")).toHaveText(
      "Pending owner or admin review",
    );
    await expect(page.locator(".mm-demo-label")).toContainText(
      "Example project",
    );
    await expect(page.locator(".mm-knowledge-stage")).not.toContainText(
      /predictive|autonomous|99.9%|trusted by/i,
    );

    const knowledge = await page.evaluate(() => {
      const answer = document
        .querySelector(".mm-answer-panel")!
        .getBoundingClientRect();
      const source = document
        .querySelector(".mm-source-window")!
        .getBoundingClientRect();
      return {
        answerRight: answer.right,
        answerBottom: answer.bottom,
        sourceLeft: source.left,
        sourceTop: source.top,
      };
    });
    if (width > 700) {
      expect(knowledge.sourceLeft).toBeGreaterThan(knowledge.answerRight);
    } else {
      expect(knowledge.sourceTop).toBeGreaterThan(knowledge.answerBottom);
    }
    // Check rendered text inside its own pane, not just the document scrollbar.
    const spills = await page
      .locator(
        ".mm-dependency-path,.mm-risk-evidence,.mm-source-window,.mm-answer-panel,.mm-schedule,.mm-plan-steps,.mm-discussion-window",
      )
      .evaluateAll((panes) =>
        panes.flatMap((pane) => {
          const bounds = pane.getBoundingClientRect();
          const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
          const spills: string[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (
              !node.textContent?.trim() ||
              node.parentElement?.closest(
                ".sr-only,.mm-compact-due,.mm-compact-overdue",
              )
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
      if (width <= 700)
        expect(path[i]!.y).toBeGreaterThanOrEqual(path[i - 1]!.bottom - 1);
      else expect(path[i]!.x).toBeGreaterThanOrEqual(path[i - 1]!.right - 1);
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

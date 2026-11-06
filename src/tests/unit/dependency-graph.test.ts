import { describe, expect, it } from "vitest";
import {
  computeRisks,
  validateDependency,
  validateStatusChange,
  reachable,
  GRAPH_LIMITS,
  type GraphTask,
  type GraphEdge,
  type GraphSnapshot,
} from "@/modules/dependency-graph/engine";
import {
  createDependencySchema,
  dependencyListSchema,
  riskQuerySchema,
} from "@/modules/dependency-graph/schemas";
const asOf = new Date("2026-11-06T12:00:00Z");
const task = (
  id: string,
  status: GraphTask["status"] = "todo",
  dueAt: Date | null = null,
): GraphTask => ({ id, status, dueAt });
const edge = (a: string, b: string): GraphEdge => ({
  prerequisiteTaskId: a,
  dependentTaskId: b,
});
const snap = (
  ids: string[],
  pairs: [string, string][] = [],
): GraphSnapshot => ({
  tasks: ids.map((id) => task(id)),
  edges: pairs.map(([a, b]) => edge(a, b)),
});
const code = (fn: () => unknown, expected: string) => {
  try {
    fn();
    throw new Error("Expected rejection");
  } catch (error) {
    expect(error).toMatchObject({ code: expected });
  }
};

describe("deterministic dependency DAG (pure, no network/AI)", () => {
  it("finds reachability iteratively, including disconnected/missing nodes", () => {
    const g = new Map([
      ["a", ["b"]],
      ["b", ["c"]],
      ["d", []],
    ]);
    expect(reachable(g, "a", "c")).toBe(true);
    expect(reachable(g, "c", "a")).toBe(false);
    expect(reachable(g, "a", "d")).toBe(false);
    expect(reachable(g, "missing", "a")).toBe(false);
    expect(reachable(g, "a", "a")).toBe(true);
  });
  it("allows empty-edge, branching, diamond and disconnected insertions", () => {
    expect(() =>
      validateDependency(snap(["a", "b"]), edge("a", "b")),
    ).not.toThrow();
    const g = snap(
      ["a", "b", "c", "d", "e"],
      [
        ["a", "b"],
        ["a", "c"],
        ["b", "d"],
        ["c", "d"],
      ],
    );
    expect(() => validateDependency(g, edge("d", "e"))).not.toThrow();
    expect(() => validateDependency(g, edge("b", "c"))).not.toThrow();
  });
  it.each([
    [snap(["a"]), edge("a", "a"), "DEPENDENCY_SELF"],
    [snap(["a", "b"], [["a", "b"]]), edge("a", "b"), "DEPENDENCY_EXISTS"],
    [snap(["a", "b"], [["a", "b"]]), edge("b", "a"), "DEPENDENCY_CYCLE"],
    [
      snap(
        ["a", "b", "c"],
        [
          ["a", "b"],
          ["b", "c"],
        ],
      ),
      edge("c", "a"),
      "DEPENDENCY_CYCLE",
    ],
    [
      snap(
        ["a", "b", "c", "d"],
        [
          ["a", "b"],
          ["a", "c"],
          ["c", "d"],
        ],
      ),
      edge("d", "a"),
      "DEPENDENCY_CYCLE",
    ],
    [snap(["a"]), edge("a", "missing"), "NOT_FOUND"],
  ] as const)("rejects self/duplicate/cyclic/missing candidate %#", (g, e, c) =>
    code(() => validateDependency(g, e), c),
  );
  it("handles a maximum-length chain without recursion", () => {
    const ids = Array.from({ length: GRAPH_LIMITS.tasks }, (_, i) =>
      String(i).padStart(4, "0"),
    );
    const g = snap(
      ids,
      ids.slice(1).map((id, i) => [ids[i]!, id]),
    );
    code(
      () => validateDependency(g, edge(ids.at(-1)!, ids[0]!)),
      "DEPENDENCY_CYCLE",
    );
  });
  it.each([
    { tasks: [task("a"), task("a")], edges: [] },
    { tasks: [task("a")], edges: [edge("a", "missing")] },
    snap(["a"], [["a", "a"]]),
    snap(
      ["a", "b"],
      [
        ["a", "b"],
        ["a", "b"],
      ],
    ),
    snap(
      ["a", "b", "c"],
      [
        ["a", "b"],
        ["b", "c"],
        ["c", "a"],
      ],
    ),
    { tasks: [task("a"), task("b", "done")], edges: [edge("a", "b")] },
  ])("fails closed on inconsistent stored graph %#", (g) =>
    code(() => computeRisks("p", g, asOf), "GRAPH_INVALID"),
  );
  it("rejects an incomplete prerequisite to a completed dependent", () => {
    const g = { tasks: [task("a"), task("b", "done")], edges: [] };
    code(
      () => validateDependency(g, edge("a", "b")),
      "PREREQUISITE_INCOMPLETE",
    );
    g.tasks[0]! = task("a", "done");
    expect(() => validateDependency(g, edge("a", "b"))).not.toThrow();
  });
  it.each([
    ["todo", "done", true, false, "PREREQUISITE_INCOMPLETE"],
    ["done", "blocked", false, true, "DEPENDENT_COMPLETED"],
    ["done", "in_progress", false, true, "DEPENDENT_COMPLETED"],
  ] as const)(
    "rejects contradictory completion/reopening %#",
    (current, next, inc, done, c) =>
      code(() => validateStatusChange(current, next, inc, done), c),
  );
  it.each([
    ["todo", "done", false, false],
    ["done", "todo", false, false],
    ["done", "done", true, true],
    ["done", undefined, true, true],
    ["blocked", "in_progress", true, true],
  ] as const)(
    "preserves repeated/unrelated/allowed transitions %#",
    (current, next, incomplete, completed) =>
      expect(() =>
        validateStatusChange(current, next, incomplete, completed),
      ).not.toThrow(),
  );
});
describe("deterministic project risk evidence", () => {
  it("returns predictable empty output", () =>
    expect(computeRisks("p", snap([]), asOf)).toEqual({
      projectId: "p",
      computedAt: asOf.toISOString(),
      overdueTaskIds: [],
      blockedTasks: [],
      riskSources: [],
      downstreamImpact: [],
    }));
  it("distinguishes exact, before, future, missing and completed due dates", () => {
    const g = {
      tasks: [
        task("past", "todo", new Date(asOf.getTime() - 1)),
        task("equal", "todo", asOf),
        task("future", "todo", new Date(asOf.getTime() + 1)),
        task("missing"),
        task("done", "done", new Date(0)),
      ],
      edges: [],
    };
    expect(computeRisks("p", g, asOf).overdueTaskIds).toEqual(["past"]);
  });
  it("reports direct incomplete parents separately from manual status", () => {
    const tasks = [
      task("a", "done"),
      task("b"),
      task("c", "in_progress"),
      task("d", "blocked"),
    ];
    const result = computeRisks(
      "p",
      { tasks, edges: [edge("a", "c"), edge("b", "c")] },
      asOf,
    );
    expect(result.blockedTasks).toEqual([
      {
        taskId: "c",
        incompletePrerequisiteIds: ["b"],
        reason: "prerequisite_incomplete",
      },
    ]);
    expect(result.riskSources).toEqual([
      { taskId: "d", reasons: ["manual_blocked"] },
    ]);
    expect(tasks[2]!.status).toBe("in_progress");
  });
  it("propagates Backend API â†’ Frontend Integration â†’ QA â†’ Launch with actual shortest paths", () => {
    const ids = ["01-backend", "02-frontend", "03-qa", "04-launch"];
    const g = snap(
      ids,
      ids.slice(1).map((id, i) => [ids[i]!, id]),
    );
    g.tasks[0]!.status = "blocked";
    g.tasks[0]!.dueAt = new Date(0);
    const result = computeRisks("p", g, asOf);
    expect(result.overdueTaskIds).toEqual([ids[0]!]);
    expect(result.downstreamImpact).toEqual(
      ids.slice(1).map((id, i) => ({
        sourceTaskId: ids[0]!,
        affectedTaskId: id,
        pathTaskIds: ids.slice(0, i + 2),
      })),
    );
    expect(result.riskSources[0]!.reasons).toEqual([
      "overdue",
      "manual_blocked",
    ]);
  });
  it("deduplicates diamond pairs, sorts IDs and selects lexicographic shortest paths", () => {
    const g = snap(
      ["d", "c", "b", "a", "isolated"],
      [
        ["c", "d"],
        ["a", "c"],
        ["b", "d"],
        ["a", "b"],
      ],
    );
    g.tasks.find((t) => t.id === "a")!.status = "blocked";
    const result = computeRisks("p", g, asOf);
    expect(result.downstreamImpact).toEqual([
      { sourceTaskId: "a", affectedTaskId: "b", pathTaskIds: ["a", "b"] },
      { sourceTaskId: "a", affectedTaskId: "c", pathTaskIds: ["a", "c"] },
      { sourceTaskId: "a", affectedTaskId: "d", pathTaskIds: ["a", "b", "d"] },
    ]);
    expect(
      computeRisks(
        "p",
        { tasks: [...g.tasks].reverse(), edges: [...g.edges].reverse() },
        asOf,
      ),
    ).toEqual(result);
    expect(JSON.stringify(computeRisks("p", g, asOf))).toBe(
      JSON.stringify(result),
    );
  });
  it("prefers a shorter alternative over an earlier neighbor's longer path", () => {
    const g = snap(
      ["a", "b", "c", "d", "e"],
      [
        ["a", "b"],
        ["b", "c"],
        ["c", "e"],
        ["a", "d"],
        ["d", "e"],
      ],
    );
    g.tasks[0]!.status = "blocked";
    expect(
      computeRisks("p", g, asOf).downstreamImpact.at(-1)!.pathTaskIds,
    ).toEqual(["a", "d", "e"]);
  });
  it("separates multiple source/affected pairs and excludes completed/disconnected components", () => {
    const g = {
      tasks: [
        task("a", "blocked"),
        task("b", "blocked"),
        task("c"),
        task("done", "done", new Date(0)),
        task("isolated"),
      ],
      edges: [edge("a", "c"), edge("b", "c"), edge("done", "b")],
    };
    expect(
      computeRisks("p", g, asOf).downstreamImpact.map((x) => [
        x.sourceTaskId,
        x.affectedTaskId,
      ]),
    ).toEqual([
      ["a", "c"],
      ["b", "c"],
    ]);
  });
  it("fails closed for an impossible completed intermediate rather than inventing paths", () =>
    code(
      () =>
        computeRisks(
          "p",
          {
            tasks: [task("a", "blocked"), task("b", "done"), task("c")],
            edges: [edge("a", "b"), edge("b", "c")],
          },
          asOf,
        ),
      "GRAPH_INVALID",
    ));
  it.each([new Date(NaN)])("rejects invalid evaluation time", (date) =>
    code(() => computeRisks("p", snap([]), date), "INVALID_REQUEST"),
  );
  it("rejects invalid stored due dates", () =>
    code(
      () =>
        computeRisks(
          "p",
          { tasks: [task("a", "todo", new Date(NaN))], edges: [] },
          asOf,
        ),
      "GRAPH_INVALID",
    ));
  it("rejects task and edge snapshot overflow", () => {
    code(
      () =>
        computeRisks(
          "p",
          {
            tasks: Array.from({ length: 1001 }, (_, i) => task(String(i))),
            edges: [],
          },
          asOf,
        ),
      "GRAPH_LIMIT_EXCEEDED",
    );
    code(
      () =>
        computeRisks(
          "p",
          {
            tasks: [],
            edges: Array.from({ length: 5001 }, () => edge("a", "b")),
          },
          asOf,
        ),
      "GRAPH_LIMIT_EXCEEDED",
    );
  });
  it("rejects insertion at edge capacity while accepting analysis at capacity", () => {
    const ids = Array.from({ length: 102 }, (_, i) =>
        String(i).padStart(4, "0"),
      ),
      pairs: [string, string][] = [];
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++)
        if (pairs.length < 5000) pairs.push([ids[i]!, ids[j]!]);
    const snapshot = snap(ids, pairs);
    expect(computeRisks("p", snapshot, asOf).downstreamImpact).toEqual([]);
    code(
      () => validateDependency(snapshot, edge(ids[100]!, ids[101]!)),
      "GRAPH_LIMIT_EXCEEDED",
    );
  });
  it("rejects evidence-pair explosion without returning partial findings", () => {
    const sources = Array.from({ length: 45 }, (_, i) =>
        task(`s${i}`, "blocked"),
      ),
      targets = Array.from({ length: 45 }, (_, i) => task(`t${i}`));
    code(
      () =>
        computeRisks(
          "p",
          {
            tasks: [...sources, ...targets],
            edges: sources.flatMap((s) => targets.map((t) => edge(s.id, t.id))),
          },
          asOf,
        ),
      "GRAPH_LIMIT_EXCEEDED",
    );
  });
  it("rejects long evidence expansion independently of pair count", () => {
    const ids = Array.from({ length: 201 }, (_, i) =>
        String(i).padStart(4, "0"),
      ),
      g = snap(
        ids,
        ids.slice(1).map((id, i) => [ids[i]!, id]),
      );
    g.tasks[0]!.status = "blocked";
    code(() => computeRisks("p", g, asOf), "GRAPH_LIMIT_EXCEEDED");
  });
});
describe("graph API input schemas", () => {
  it("canonicalizes valid uppercase UUIDs before graph identity comparisons", () => {
    const id = "ABCDEFAB-CDEF-4ABC-8DEF-ABCDEFABCDEF";
    expect(
      createDependencySchema.parse({
        prerequisiteTaskId: id,
        dependentTaskId: id,
      }),
    ).toEqual({
      prerequisiteTaskId: id.toLowerCase(),
      dependentTaskId: id.toLowerCase(),
    });
  });
  it.each([
    {},
    { prerequisiteTaskId: "bad", dependentTaskId: "bad" },
    {
      prerequisiteTaskId: "11111111-1111-4111-8111-111111111111",
      dependentTaskId: "22222222-2222-4222-8222-222222222222",
      createdBy: "forged",
    },
  ])("rejects missing/invalid/forged edge data %#", (input) =>
    expect(createDependencySchema.safeParse(input).success).toBe(false),
  );
  it("bounds lists and rejects risk query overrides", () => {
    expect(dependencyListSchema.parse({})).toEqual({ limit: 20 });
    for (const input of [
      { limit: 51 },
      { limit: 0 },
      { cursor: "bad" },
      { workspaceId: "forged" },
    ])
      expect(dependencyListSchema.safeParse(input).success).toBe(false);
    expect(
      riskQuerySchema.safeParse({ asOf: asOf.toISOString() }).success,
    ).toBe(false);
  });
});

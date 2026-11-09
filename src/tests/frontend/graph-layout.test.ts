import { describe, expect, it } from "vitest";
import { graphLayout } from "@/frontend/graph-layout";
import type { Schema, Task } from "@/frontend/api/types";

const task = (id: string) => ({ id, title: id, status: "todo" }) as Task;
const edge = (from: string, to: string) =>
  ({
    id: from + to,
    prerequisiteTaskId: from,
    dependentTaskId: to,
  }) as Schema<"Dependency">;
describe("loaded dependency graph layout", () => {
  it("places prerequisites before dependents across a branching path without overlap", () => {
    const result = graphLayout(
      [task("c"), task("b"), task("a"), task("d")],
      [edge("a", "b"), edge("a", "d"), edge("b", "c"), edge("d", "c")],
    );
    const positions = new Map(
      result.positions.map((node) => [node.id, node.position]),
    );
    expect(result.invalid).toBe(false);
    expect(positions.get("a")!.x).toBeLessThan(positions.get("b")!.x);
    expect(positions.get("b")!.x).toBeLessThan(positions.get("c")!.x);
    expect(positions.get("b")!.y).not.toBe(positions.get("d")!.y);
  });
  it("never invents missing tasks and reports connections outside the loaded view", () => {
    const result = graphLayout(
      [task("a"), task("b")],
      [edge("a", "b"), edge("b", "not-loaded")],
    );
    expect(result.positions.map((node) => node.id)).toEqual(["a", "b"]);
    expect(result.edges).toHaveLength(1);
    expect(result.hiddenEdges).toBe(1);
  });
  it("flags invalid cyclic input without looping", () => {
    const result = graphLayout(
      [task("a"), task("b")],
      [edge("a", "b"), edge("b", "a")],
    );
    expect(result.invalid).toBe(true);
    expect(result.positions).toHaveLength(2);
  });
});

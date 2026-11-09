import type { Schema, Task } from "./api/types";

/** Layout only the loaded subgraph. Never infer missing tasks or dependencies. */
export function graphLayout(
  tasks: Task[],
  dependencies: Schema<"Dependency">[],
) {
  const ids = new Set(tasks.map((task) => task.id));
  const visible = dependencies.filter(
    (edge) => ids.has(edge.prerequisiteTaskId) && ids.has(edge.dependentTaskId),
  );
  const incoming = new Map(tasks.map((task) => [task.id, 0]));
  const outgoing = new Map<string, string[]>();
  const levels = new Map(tasks.map((task) => [task.id, 0]));
  for (const edge of visible) {
    incoming.set(
      edge.dependentTaskId,
      (incoming.get(edge.dependentTaskId) ?? 0) + 1,
    );
    outgoing.set(edge.prerequisiteTaskId, [
      ...(outgoing.get(edge.prerequisiteTaskId) ?? []),
      edge.dependentTaskId,
    ]);
  }
  const queue = tasks
    .filter((task) => incoming.get(task.id) === 0)
    .map((task) => task.id);
  let count = 0;
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index]!;
    count++;
    for (const next of outgoing.get(id) ?? []) {
      levels.set(
        next,
        Math.max(levels.get(next) ?? 0, (levels.get(id) ?? 0) + 1),
      );
      incoming.set(next, (incoming.get(next) ?? 0) - 1);
      if (incoming.get(next) === 0) queue.push(next);
    }
  }
  const rows = new Map<number, number>();
  return {
    edges: visible,
    hiddenEdges: dependencies.length - visible.length,
    invalid: count !== tasks.length,
    positions: tasks.map((task) => {
      const level = levels.get(task.id) ?? 0;
      const row = rows.get(level) ?? 0;
      rows.set(level, row + 1);
      return { id: task.id, position: { x: level * 320, y: row * 152 } };
    }),
  };
}

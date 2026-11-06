import { ApiError } from "@/lib/api/errors";

// Snapshot and evidence limits are independent: a small DAG can have O(V²) impacts.
export const GRAPH_LIMITS = {
  tasks: 1000,
  edges: 5000,
  impacts: 2000,
  pathTaskIds: 20000,
} as const;
export type GraphTask = {
  id: string;
  status: "todo" | "in_progress" | "blocked" | "done";
  dueAt: Date | null;
};
export type GraphEdge = { prerequisiteTaskId: string; dependentTaskId: string };
export type GraphSnapshot = {
  tasks: readonly GraphTask[];
  edges: readonly GraphEdge[];
};
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function assertSnapshotBounds(snapshot: GraphSnapshot) {
  if (
    snapshot.tasks.length > GRAPH_LIMITS.tasks ||
    snapshot.edges.length > GRAPH_LIMITS.edges
  )
    throw new ApiError("GRAPH_LIMIT_EXCEEDED");
}
function graph(snapshot: GraphSnapshot) {
  assertSnapshotBounds(snapshot);
  const tasks = new Map(snapshot.tasks.map((task) => [task.id, task]));
  if (tasks.size !== snapshot.tasks.length) throw new ApiError("GRAPH_INVALID");
  const outgoing = new Map<string, string[]>(),
    incoming = new Map<string, string[]>();
  for (const id of tasks.keys()) {
    outgoing.set(id, []);
    incoming.set(id, []);
  }
  const pairs = new Set<string>();
  for (const edge of snapshot.edges) {
    const { prerequisiteTaskId: a, dependentTaskId: b } = edge;
    const pair = `${a}|${b}`;
    if (!tasks.has(a) || !tasks.has(b) || a === b || pairs.has(pair))
      throw new ApiError("GRAPH_INVALID");
    pairs.add(pair);
    outgoing.get(a)!.push(b);
    incoming.get(b)!.push(a);
    if (tasks.get(b)!.status === "done" && tasks.get(a)!.status !== "done")
      throw new ApiError("GRAPH_INVALID");
  }
  for (const neighbors of [...outgoing.values(), ...incoming.values()])
    neighbors.sort(compare);
  // Kahn's algorithm detects invalid persisted cycles without recursion or path enumeration.
  const indegree = new Map(
    [...incoming].map(([id, parents]) => [id, parents.length]),
  );
  const queue = [...tasks.keys()]
    .filter((id) => indegree.get(id) === 0)
    .sort(compare);
  for (let head = 0; head < queue.length; head++) {
    for (const next of outgoing.get(queue[head]!)!) {
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }
  if (queue.length !== tasks.size) throw new ApiError("GRAPH_INVALID");
  return { tasks, outgoing, incoming, pairs };
}

// Iterative BFS; sorted neighbors give the lexicographically smallest shortest path.
export function reachable(
  outgoing: ReadonlyMap<string, readonly string[]>,
  from: string,
  to: string,
) {
  const queue = [from],
    visited = new Set(queue);
  for (let head = 0; head < queue.length; head++) {
    if (queue[head] === to) return true;
    for (const next of outgoing.get(queue[head]!) ?? [])
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
  }
  return false;
}
export function validateDependency(
  snapshot: GraphSnapshot,
  candidate: GraphEdge,
) {
  const g = graph(snapshot),
    { prerequisiteTaskId: a, dependentTaskId: b } = candidate;
  if (!g.tasks.has(a) || !g.tasks.has(b)) throw new ApiError("NOT_FOUND");
  if (a === b) throw new ApiError("DEPENDENCY_SELF");
  if (g.pairs.has(`${a}|${b}`)) throw new ApiError("DEPENDENCY_EXISTS");
  if (reachable(g.outgoing, b, a)) throw new ApiError("DEPENDENCY_CYCLE");
  if (g.tasks.get(b)!.status === "done" && g.tasks.get(a)!.status !== "done")
    throw new ApiError("PREREQUISITE_INCOMPLETE");
  if (snapshot.edges.length === GRAPH_LIMITS.edges)
    throw new ApiError("GRAPH_LIMIT_EXCEEDED");
}
export function validateStatusChange(
  current: string,
  requested: string | undefined,
  incompletePrerequisite: boolean,
  completedDependent: boolean,
) {
  if (requested === undefined || requested === current) return;
  if (requested === "done" && incompletePrerequisite)
    throw new ApiError("PREREQUISITE_INCOMPLETE");
  if (current === "done" && requested !== "done" && completedDependent)
    throw new ApiError("DEPENDENT_COMPLETED");
}

export function computeRisks(
  projectId: string,
  snapshot: GraphSnapshot,
  asOf: Date,
) {
  if (!Number.isFinite(asOf.getTime())) throw new ApiError("INVALID_REQUEST");
  const g = graph(snapshot),
    ordered = [...g.tasks.values()].sort((a, b) => compare(a.id, b.id));
  for (const task of ordered)
    if (task.dueAt && !Number.isFinite(task.dueAt.getTime()))
      throw new ApiError("GRAPH_INVALID");
  const overdue = (task: GraphTask) =>
    task.status !== "done" &&
    task.dueAt !== null &&
    task.dueAt.getTime() < asOf.getTime();
  const overdueTaskIds = ordered.filter(overdue).map((task) => task.id);
  const blockedTasks = ordered
    .filter((task) => task.status !== "done")
    .flatMap((task) => {
      const incompletePrerequisiteIds = g.incoming
        .get(task.id)!
        .filter((id) => g.tasks.get(id)!.status !== "done");
      return incompletePrerequisiteIds.length
        ? [
            {
              taskId: task.id,
              incompletePrerequisiteIds,
              reason: "prerequisite_incomplete" as const,
            },
          ]
        : [];
    });
  const riskSources = ordered
    .filter(
      (task) =>
        task.status !== "done" && (overdue(task) || task.status === "blocked"),
    )
    .map((task) => ({
      taskId: task.id,
      reasons: [
        ...(overdue(task) ? ["overdue" as const] : []),
        ...(task.status === "blocked" ? ["manual_blocked" as const] : []),
      ],
    }));
  const downstreamImpact: {
    sourceTaskId: string;
    affectedTaskId: string;
    pathTaskIds: string[];
  }[] = [];
  let pathIds = 0;
  for (const source of riskSources) {
    const parent = new Map<string, string | null>([[source.taskId, null]]),
      queue = [source.taskId];
    for (let head = 0; head < queue.length; head++) {
      for (const next of g.outgoing.get(queue[head]!)!) {
        // Completion is a propagation barrier. The invariant also rules out an incomplete ancestor of a completed node.
        if (!parent.has(next) && g.tasks.get(next)!.status !== "done") {
          parent.set(next, queue[head]!);
          queue.push(next);
        }
      }
    }
    for (const affected of queue.slice(1).sort(compare)) {
      if (downstreamImpact.length === GRAPH_LIMITS.impacts)
        throw new ApiError("GRAPH_LIMIT_EXCEEDED");
      const path: string[] = [];
      for (
        let at: string | null = affected;
        at !== null;
        at = parent.get(at)!
      ) {
        path.push(at);
        if (++pathIds > GRAPH_LIMITS.pathTaskIds)
          throw new ApiError("GRAPH_LIMIT_EXCEEDED");
      }
      downstreamImpact.push({
        sourceTaskId: source.taskId,
        affectedTaskId: affected,
        pathTaskIds: path.reverse(),
      });
    }
  }
  return {
    projectId,
    computedAt: asOf.toISOString(),
    overdueTaskIds,
    blockedTasks,
    riskSources,
    downstreamImpact,
  };
}

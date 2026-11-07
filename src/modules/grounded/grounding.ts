import { ApiError } from "@/lib/api/errors";
import { contentHash } from "@/modules/documents/chunking";
import {
  computeRisks,
  type GraphSnapshot,
} from "@/modules/dependency-graph/engine";
import {
  selectionSchema,
  GROUNDED_LIMITS,
  type GroundedContext,
  type Evidence,
} from "./schemas";
export function boundedContext(context: GroundedContext) {
  const text = JSON.stringify(context);
  if (
    context.evidence.length > GROUNDED_LIMITS.facts ||
    Buffer.byteLength(text) > GROUNDED_LIMITS.contextBytes
  )
    throw new ApiError("AI_CONTEXT_LIMIT_EXCEEDED");
  return text;
}
export function validateSelections(
  raw: string,
  evidence: Evidence[],
  exact: boolean,
) {
  if (Buffer.byteLength(raw) > GROUNDED_LIMITS.responseBytes)
    throw new ApiError("AI_GROUNDING_INVALID");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError("AI_GROUNDING_INVALID");
  }
  const result = selectionSchema.safeParse(parsed);
  if (!result.success) throw new ApiError("AI_GROUNDING_INVALID");
  const known = new Map(evidence.map((e) => [e.id, e.text]));
  for (const selection of result.data.selections) {
    const source = known.get(selection.id);
    if (
      !source ||
      (exact
        ? source !== selection.text
        : selection.text.length < 16 ||
          selection.text.length > 400 ||
          !source.includes(selection.text))
    )
      throw new ApiError("AI_GROUNDING_INVALID");
  }
  if (exact && !result.data.selections.length)
    throw new ApiError("AI_GROUNDING_INVALID");
  return result.data.selections;
}
export function healthFacts(
  projectId: string,
  snapshot: GraphSnapshot,
  now: Date,
  titles: Readonly<Record<string, string>> = {},
) {
  const risks = computeRisks(projectId, snapshot, now);
  const label = (id: string) =>
    titles[id] ? `${JSON.stringify(titles[id])} (${id})` : id;
  const facts: (Evidence & { taskIds: string[]; pathTaskIds: string[] })[] = [];
  const add = (text: string, taskIds: string[], pathTaskIds: string[] = []) =>
    facts.push({ id: `fact-${facts.length}`, text, taskIds, pathTaskIds });
  if (!snapshot.tasks.length) add("This project has no tasks.", []);
  for (const source of risks.riskSources)
    add(
      `Task ${label(source.taskId)} is ${source.reasons.map((r) => (r === "overdue" ? "overdue" : "manually blocked")).join(" and ")}.`,
      [source.taskId],
    );
  for (const impact of risks.downstreamImpact)
    add(
      `Task ${label(impact.affectedTaskId)} is downstream of risk source ${label(impact.sourceTaskId)} through dependency path ${impact.pathTaskIds.join(" → ")}.`,
      impact.pathTaskIds,
      impact.pathTaskIds,
    );
  for (const blocked of risks.blockedTasks)
    add(
      `Task ${label(blocked.taskId)} has incomplete prerequisites: ${blocked.incompletePrerequisiteIds.join(", ")}.`,
      [blocked.taskId, ...blocked.incompletePrerequisiteIds],
    );
  if (!facts.length)
    add(
      "No overdue tasks, manually blocked tasks or incomplete prerequisite blockers were detected.",
      [],
    );
  const evidence = facts.slice(0, GROUNDED_LIMITS.facts);
  if (evidence.some((e) => e.text.length > 900))
    throw new ApiError("AI_CONTEXT_LIMIT_EXCEEDED");
  const stableRisks = { ...risks, computedAt: undefined };
  // Task/edge insertion order does not affect the fingerprint. Advancing time across
  // a due date changes stableRisks, so it also supersedes a pending explanation.
  const fingerprint = contentHash(
    JSON.stringify({
      titles: Object.fromEntries(
        Object.entries(titles).sort(([a], [b]) => a.localeCompare(b)),
      ),
      tasks: [...snapshot.tasks].sort((a, b) => a.id.localeCompare(b.id)),
      edges: [...snapshot.edges].sort((a, b) =>
        JSON.stringify(a).localeCompare(JSON.stringify(b)),
      ),
      risks: stableRisks,
    }),
  );
  return {
    risks,
    evidence,
    fingerprint,
    totalFacts: facts.length,
    hasRisks: !!(risks.riskSources.length || risks.blockedTasks.length),
  };
}

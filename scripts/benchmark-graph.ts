import { performance } from "node:perf_hooks";
import { cpus, platform, release, arch, totalmem } from "node:os";
import { mkdir, writeFile } from "node:fs/promises";
import {
  computeRisks,
  type GraphTask,
  type GraphEdge,
} from "../src/modules/dependency-graph/engine";
const tasks: GraphTask[] = Array.from({ length: 1000 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  status: i === 0 ? "blocked" : "todo",
  dueAt: null,
}));
const edges: GraphEdge[] = Array.from({ length: 500 }, (_, i) =>
  Array.from({ length: 10 }, (_, j) => ({
    prerequisiteTaskId: tasks[i]!.id,
    dependentTaskId: tasks[i + j + 1]!.id,
  })),
).flat();
const snapshot = { tasks, edges },
  asOf = new Date("2026-11-06T12:00:00Z");
for (let i = 0; i < 10; i++) computeRisks("benchmark", snapshot, asOf);
const samples = [];
let result;
for (let i = 0; i < 100; i++) {
  const start = performance.now();
  result = computeRisks("benchmark", snapshot, asOf);
  samples.push(performance.now() - start);
}
samples.sort((a, b) => a - b);
const evidence = {
  measuredAt: new Date().toISOString(),
  environment: {
    node: process.version,
    platform: platform(),
    release: release(),
    arch: arch(),
    cpu: cpus()[0]?.model,
    logicalCpus: cpus().length,
    ramGiB: Number((totalmem() / 2 ** 30).toFixed(1)),
  },
  method:
    "Single-process pure computeRisks; performance.now; 10 warmups, 100 measured calls; excludes database, Auth, HTTP and serialization",
  tasks: tasks.length,
  edges: edges.length,
  riskSources: result!.riskSources.length,
  impacts: result!.downstreamImpact.length,
  pathTaskIds: result!.downstreamImpact.reduce(
    (sum, row) => sum + row.pathTaskIds.length,
    0,
  ),
  milliseconds: {
    min: samples[0],
    p50: samples[49],
    p95: samples[94],
    max: samples.at(-1),
  },
};
await mkdir(".local", { recursive: true });
await writeFile(
  ".local/phase4-benchmark.json",
  JSON.stringify(evidence, null, 2) + "\n",
);
console.log(JSON.stringify(evidence, null, 2));

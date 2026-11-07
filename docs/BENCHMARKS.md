# Phase 7 backend measurements

These are local observations, not throughput/SLA claims. The datasets, execution paths and included latency differ; do not treat pure algorithm timings as HTTP performance.

Measured 2026-11-07 on Windows x64 10.0.26200, Intel Core i5-13420H (12 logical CPUs), 15.6 GiB RAM, Node v24.16.0. Isolated database: PostgreSQL 16.15/pgvector 0.8.2. Live API: loopback production Next.js with remote Supabase PostgreSQL 17.11/Auth. Timing uses `performance.now()`, sequential samples, sorted nearest-rank p50/p95; setup is excluded from per-operation samples.

| Path                                     | Fixed dataset                                                                      | Warmups / samples | Median    | p95       | Scope                                                                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------- | ----------------- | --------- | --------- | -------------------------------------------------------------------------------------------------------------------------- |
| Pure `computeRisks`                      | 1000 tasks, 5000 DAG edges, one risk source, 509 impacts/13718 path-ID occurrences | 10 / 100          | 4.69 ms   | 7.16 ms   | In-process only; excludes DB, Auth, HTTP and serialization                                                                 |
| Actual local project-risk service        | 100 tasks, 99 chain edges                                                          | 5 / 30            | 3.96 ms   | 5.50 ms   | Workspace lock, scoped real SQL snapshot and deterministic risk computation; isolated trusted fixture actor                |
| Actual local pgvector search service     | 50 documents, 100 chunks, vector(768), limit5                                      | 5 / 30            | 11.02 ms  | 13.69 ms  | Reservations, deterministic mock query embedding, actual scoped cosine SQL and final accounting; no Auth/HTTP/Gemini       |
| Authenticated loopback HTTP `GET /risks` | Four actual demo tasks, three edges                                                | 2 / 10            | 352.38 ms | 363.00 ms | Includes remote Supabase Auth/PostgreSQL, handler/service/JSON, loopback fetch and client schema validation; no model call |

The final complete 59-check demo took **33.00 seconds**, including deliberate mutations, denial tests, authentication, network and ten timed risk reads. It is one full workflow observation, not a latency distribution. Final HTTP evidence: 2026-11-07T15:03:02.609Z. With ten HTTP samples, p95 is the largest observed sample and is especially noisy. No concurrent-client, large-scale vector or ANN benchmark is claimed.

Reproduce:

```powershell
npm.cmd run benchmark:graph
npm.cmd run benchmark:database
# With the mock production app and seeded synthetic fixtures running:
npm.cmd run demo:verify
```

`benchmark:database` creates a fresh guarded loopback `_test` cluster through the portable runner, seeds only that isolated database, measures the actual domain services, then stops it. It does not load the application's private database URL or flood the shared Supabase project. Native Windows pgvector installation/pins and the PG16-local/PG17-live difference are documented in [DATABASE.md](DATABASE.md). No vector operator is mocked. The mock vectors measure storage/query behavior, not semantic relevance quality.

Full safe results and environment metadata remain ignored in `.local/phase4-benchmark.json` (the existing pure-engine command rerun during Phase 7), `.local/phase7-database-benchmark.json` and `.local/phase7-demo-result.json`. The database/pure measurements completed after live demo traffic had finished; no dedicated isolated hardware or thermal/power controls are claimed. Repeated measurements may vary. A future benchmark should evaluate real workload distributions, contention and tenant selectivity before adding HNSW/IVFFlat, caching or a queue.

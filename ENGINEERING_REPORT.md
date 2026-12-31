# AlgoScope distributed execution engineering report

## Release assessment

Local integration demonstrated authenticated Java tracing across the browser, API, PostgreSQL, Redis and JDI. Keep this opt-in for controlled workloads. Public hostile-code execution, deployment recovery and horizontal capacity remain unverified. Existing uncommitted work was preserved. No remote push or cloud deployment was made.

## Audit and changes

The original Vite and React client uses a local JavaScript Web Worker, playback store and algorithm catalog. Express serves the bundle, session-protected APIs, account and learning features. Drizzle uses PostgreSQL with embedded PGlite for local testing. Synchronous execution depended on a configured provider such as Judge0 or Wandbox, and Java debugging on a separate HTTP JDI process. Mock results are restricted to development or tests. Synchronous callers held connections during execution and lacked persistent polling, durable retries and ownership fencing.

The optional design commits admission before publishing a BullMQ ticket. Consumers run in a trusted dispatcher process. The API reconciles interrupted deliveries. Only a current lease can publish a terminal result. Separate adapters preserve Java debug events and delegate run requests to configured Judge0. Only Java tracing received end-to-end queue validation. See [API, six architecture diagrams and deployment steps](docs/distributed-execution.md).

| Area | Files and effects |
|---|---|
| Database | backend/src/db/schema.ts, connection.ts, backend/drizzle/0001_executions.sql and meta files add indexed jobs and isolate PostgreSQL test references. |
| Jobs | backend/src/jobs/store.ts, queue.ts, worker.ts, adapter.ts, routes.ts, metrics.ts implement admission, fairness, leases, retries, health, cancellation, history and metrics. |
| API | backend/src/app.ts, server.ts, config/env.ts, middleware/logger.ts, routes/executionRoutes.ts, validators/executionValidators.ts and types/execution.ts wire roles, validation, scheduling and correlation. |
| Providers | backend/src/services/execution/{executionService,javaTraceProvider,judge0Provider}.ts and tracer/java/worker/server.ts handle cancellation, limits and provider settings. |
| Frontend | frontend/src/pages/Playground.tsx, features/code-playground/queuedExecution.ts and services/executionApi.ts handle online lanes, authenticated submission, backoff, status, cancellation, errors, duration and playback. |
| Delivery | backend/package.json, package-lock.json, .env.example, compose.queue.yaml, compose.monitoring.yaml, monitoring/, k8s/overlays/queue/, k8s/queue-scaling.yaml Jenkinsfile and .github/workflows/ci.yml add dependencies, operations and integration checks. |
| Verification | backend/tests/jobs.test.ts, queueCrash.ts, queueBenchmark.ts, README.md, ARCHITECTURE.md, SECURITY.md, CONTRIBUTING.md, BENCHMARKS.md and docs/distributed-execution.md provide tests, evidence and operation guidance. |

## Defects and safeguards

- Production synchronous Java tracing now honors its enable flag. The browser no longer fabricates support when capability lookup fails.
- Cancellation clears ownership immediately. Abort propagation interrupts remote HTTP and requests compiler or tracer process-tree cleanup. Disconnects can still leave external submissions running.
- Java trace JSON previously shared the program stream limit, risking corrupt frames. Separate transport and output bounds preserve larger traces. Invalid Unicode and NUL input are rejected before JSONB persistence.
- Ownership checks cover reads and cancellation. A per-user submission key plus fingerprint detects conflicts. Replay protection lasts through retention. Redis tickets carry ID and attempt only. Structured attempt logs link to request IDs. The metrics endpoint requires a separate bearer credential.
- A version upgrade addressed moderate findings in the initial queue dependency tree. The production npm audit reported zero known findings at validation time. This covers installed packages, excluding container images and development dependencies.
- The overload test exposed excessive waiting. The default active capacity was reduced from the initial queue implementation's 500 to 50. The benchmark now measures adapter occupancy directly and counts never-started waiting time through expiry.

## Evidence

| Check | Outcome |
|---|---|
| Baseline and regression | 12 repository/auth, 21 HTTP/security and 16 execution checks, four frontend suites and 201 catalog tests passed. Catalog coverage is automated logic and state coverage. Visual inspection of every rendered lesson was outside the measured coverage. |
| Build | Production Vite, backend TypeScript, javac and typecheck passed. Vite warns about chunks over 500 kB. |
| Browser | Both production smoke checks passed, including the compressed homepage budget, selected playback paths, local JavaScript and authentication. The additional Chrome queue test reached the Java playback scrubber. One concurrent build and test run produced a timed-out Java job. The same integration test passed in isolation in 18.4 seconds without deadline changes, including the trace larger than 64 KiB. |
| Integration | Real Redis 8.0.5, PGlite and PostgreSQL 18.3 tested locally. Production migrations ran against a disposable PostgreSQL instance. Tested key replay and conflict, owner isolation, cancellation with an interruptible fixture, stale lease rejection, real JDI success and compile failure, simulated infrastructure failures, retry exhaustion and authenticated metrics. |
| Crash recovery | A separate dispatcher process was killed after claim. Its replacement returned the expected output 42 on attempt two. This verifies recovery in one controlled scenario. |
| Deployment | Combined Compose config and Kustomize queue, AWS and self-hosted overlays rendered. CI, KEDA and monitoring YAML parsed. Five Grafana dashboard JSON files parsed. Runtime checks remain open. |
| Load | [Measurements](BENCHMARKS.md) include successful 10, 50 and 100 bursts with extended deadlines. At 500 with a 90-second deadline, 104 completed correctly and 396 timed out. No 1000-user or scaling claim. |

## Outstanding gates

1. The Docker Linux engine pipe was unavailable. With Docker running, use the [Compose commands](docs/distributed-execution.md), then run `trivy image --exit-code 1 --severity HIGH,CRITICAL algolens:local` and the same command for `algolens-java-worker:local`. Verify Prometheus targets, alert evaluation, Grafana dashboards, CPU, memory, PID and filesystem restrictions. Base image tags still need digest verification.
2. No running validation cluster with a verified RuntimeClass, KEDA and monitoring was available. Follow the cluster dry-run and rollout commands in the guide. Exercise node loss, scale-out, API restart, dependency outages and rollback under load. Hosted CI and Jenkins deployment jobs were not executed. Both pipelines add Trivy secret scanning. Jenkins agents now require a preinstalled, verified Trivy CLI instead of downloading a mutable install script. Validate with `trivy fs --scanners secret --exit-code 1 .` on a clean checkout. Dedicated formatting and lint gates remain open.
3. Require disposable per-job runtime isolation and independent negative security tests before opening public submissions. A shared worker and a browser Web Worker do not establish that boundary. Validate provider network denial, cross-tenant filesystem and credential isolation, resource exhaustion, thread caps and cleanup. No live Judge0 sandbox was verified. Python and C++ tracing remains unimplemented and disabled.
4. Before increasing concurrency, measure high-percentile queue wait and failure rates at the intended deadline. Benchmark HTTP clients and multiple replicas under comparable conditions. Current admission serializes a count query, metrics aggregate retained records and reconciliation revisits queued rows. Monitor database cost. Rate limits on legacy routes remain process-local. Load balancing and fairness remain approximate.
5. Retry after uncertain completion can repeat program execution. Treat external side effects accordingly. Recovery, cleanup and scheduling depend on the API being available. Configure persistent service backups, TLS, alert routing and retention according to the environment.

## Resume bullets

- Built a TypeScript execution queue with PostgreSQL, Redis and BullMQ, including idempotent submissions, cancellation, retries and lease-based crash recovery.
- Integrated Java JDI with React playback and verified authenticated execution from Chrome through PostgreSQL and Redis to the debugger.
- Benchmarked Java tracing across bursts of 10–500 submissions, measured 396 timeouts under overload and reduced default admission capacity to 50 jobs.

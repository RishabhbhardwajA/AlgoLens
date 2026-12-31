# AlgoScope audit report · 15 December 2026

The audit retained the previous work in the existing checkout. AlgoScope is the approved name. The public domain remains configurable. The original build, test suite, type checks, Compose render and both Kubernetes overlays passed. A separate catalog sweep found bugs the original tests missed. [Architecture and feature inventory](ARCHITECTURE.md) · [Previous audit](docs/production-audit-2026-12-12.md)

## Findings and changes

| Severity | Root cause and impact | Fix and evidence |
| --- | --- | --- |
| High | Java worker admission used untyped fields, child processes inherited the service environment, and Kubernetes pods could receive service-account tokens. | Reused the execution schema for worker admission, enforced byte limits, limited Java process environment, disabled token mounting and added Compose PID and privilege controls. [Validator](backend/src/validators/executionValidators.ts#L10) · [Java provider](backend/src/services/execution/javaTraceProvider.ts#L24) · [Worker manifest](k8s/base/worker-deployment.yaml#L23) |
| High | Issued sessions were independent of password state. Concurrent password changes could overwrite each other. | Bound new JWTs to credential state, preserved the original expiry of existing tokens, made password changes conditional on the verified hash, and refreshed the changing browser’s session. [Auth service](backend/src/services/authService.ts#L45) · [Passport](backend/src/config/passport.ts#L50) |
| High | Jenkins could deploy after skipping tests or the image scan. The EKS rollout was automatic after a main push. | Made Jenkins deployment opt-in and rejected bypass flags. Gated EKS rollout on an explicit repository setting and the production environment. [Jenkinsfile](Jenkinsfile#L40) · [Actions](.github/workflows/ci.yml#L217) |
| High | Invert Tree reparsed a node object as a list. Grid BFS emitted steps without required events. | Cloned the parsed tree, added BFS events and bounded input, and reused grid initialization. [Invert Tree](frontend/src/algorithms/trees/invertTree.ts#L166) · [BFS](frontend/src/algorithms/graphs/bfsGraph.ts#L164) |
| Medium | Numeric parsing truncated malformed values. Tree parsing accepted unreachable or unsafe nodes. Insertion Sort rejected singleton inputs without bounding larger inputs. | Added exact integer, parent and finite-array validation. Fixed the reversed-list head marker and added deterministic and seeded tests. [Tree parser](frontend/src/utils/treeParser.ts#L15) · [Insertion Sort](frontend/src/algorithms/sorting/insertionSort.ts#L94) · [Catalog tests](frontend/tests/catalogCorrectness.test.ts#L78) |
| Medium | Playback could clear its timer while leaving the playing state set. Browser execution outlived its preset or route. | Made boundary state consistent and cancelled workers on transitions. [Playback store](frontend/src/engine/useExecutionController.ts#L93) · [Browser runner](frontend/src/engine/customCodeRunner.ts#L472) |
| Medium | Unexpected errors and logs could expose internal details. Hosting and email used environment-specific defaults. | Added correlation IDs and generic production errors. Parameterized Vercel rewrites, production crawl origins and verified senders. [Logger](backend/src/middleware/logger.ts#L4) · [Errors](backend/src/middleware/errorHandler.ts#L86) · [Vercel](vercel.mjs#L1) · [Environment](.env.example) |
| Low | Login and registration labels were visually present without programmatic associations. | Bound labels to controls. [Auth form](frontend/src/components/Auth/AuthFormPanel.tsx#L573) |

## Rebrand and compatibility

Page titles, visible copy, logo wordmarks, manifest, email and social metadata, 28 Open Graph cards, and package names now use AlgoScope. The legacy cookie names, OAuth message types, asset URLs, Kubernetes resources, image repositories, database names, volumes and Java package are retained for compatibility. Vercel requires a configured HTTPS backend origin before its next build. Public domain, callback and sender are deployment settings.

## Remaining risks

| Severity | Risk |
| --- | --- |
| Critical | Hostile Java jobs still share an OS user and worker container. Public multi-tenant execution requires a validated per-job boundary and staging evidence of network and runtime enforcement. |
| High | Live PostgreSQL, deployed browser behavior and external execution, OAuth, email and Gemini need configured staging tests. |
| Medium | Express limits remain per process. A shared public quota and effective proxy trust depend on the deployed ingress. |
| Medium | Pre-upgrade JWTs expire on their original schedule. Logout clears the cookie. Persistent revocation of copied tokens at logout remains open. |
| Medium | The full npm scan reports four moderate entries in Drizzle Kit’s development-only loader chain. The proposed forced fix would downgrade Drizzle Kit. |

## Release-readiness matrix

| Area | Status | Evidence or missing evidence |
| --- | --- | --- |
| Functional correctness | BLOCKED | Local automated checks cover core routes. Live provider and all-page verification remain open. |
| Algorithm correctness | PASS | All 23 catalog defaults passed their reference checks. Chromium verified three independent Graph Builder preset results. Exhaustive input coverage remains open. |
| Visualization correctness | BLOCKED | State and trace tests ran. Full visual and multi-device coverage remains open. |
| Code execution security | FAIL | Public multi-tenant Java execution requires per-job isolation. The current worker shares a container and operating-system identity between runs. New deployments default tracing to disabled. |
| Authentication and authorization | BLOCKED | Local auth, OTP, ownership and credential checks ran. Live Google and email remain open. |
| Input validation | PASS | HTTP, worker and algorithm validation checks ran. |
| Rate limiting | BLOCKED | Local enforcement can be measured. Shared limits and ingress identity still require staging. |
| Database integrity | BLOCKED | PGlite and migration metadata checks ran. PostgreSQL TLS, startup concurrency and restore need staging. |
| Frontend performance | BLOCKED | Build output is measurable. Core Web Vitals and representative devices remain open. |
| Backend reliability | BLOCKED | Local timeout, health and transaction checks ran. Staging availability is unmeasured. |
| Docker | BLOCKED | Compose rendered. Docker Desktop’s Linux engine pipe was unavailable for builds, runs and Trivy. |
| Kubernetes | BLOCKED | Both overlays render. Controller validation, policy enforcement, scaling and pod failures need a cluster. |
| Jenkins | BLOCKED | Pipeline reviewed. A live controller and release credentials were unavailable. |
| GitHub Actions | BLOCKED | Workflow reviewed. A hosted run was outside local verification. |
| Monitoring | BLOCKED | Structured request logs added. Deployed metrics, alerts and SLOs need measurements. |
| Deployment | BLOCKED | Domain pending and staging release gates remain open. |
| Backup and rollback | BLOCKED | Procedures documented. Restore and rollout drills need isolated staging. |

[Test evidence](TEST_REPORT.md) · [Deployment guide and runbook](DEPLOYMENT.md) · [Security policy](SECURITY.md)

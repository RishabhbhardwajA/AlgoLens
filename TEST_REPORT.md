# AlgoScope test report

## Algorithm expansion · 16 December 2026

The local expansion run reported **256 passing units**. This counts 49 backend checks, 201 Node test cases across the two catalog suites, four legacy frontend scripts as suites, and two built-bundle checks. No final local unit failed or was skipped. Blocked environment checks appear below.

| Verification item | Result | Evidence |
| --- | --- | --- |
| Original and expanded lesson correctness | PASS | All 179 registered lessons have checked reference outcomes. The 156 new cases verify input immutability, deterministic playback, source-line bounds, finite table values, valid active cells, and connected tree trace edges. |
| Independent and cross-approach checks | PASS | Seeded comparisons cover subsets, forest weight, shortest paths, seven sorting methods, range queries, heaps, string matching, bounded digit counts, egg dropping, tours, stock schedules, strong components, minimum cut, and AVL ordering and balance. Additional cases check invalid schemas, maximum-size searches, negative cycles, and parallel edges. |
| Browser and visualization regression | PASS | Chromium exercised discovery, A–Z ordering, lazy TypeScript source, custom DP input, timeline endpoints and single-step keys, stale-trace reset, graph adjacency views at a mobile viewport, and an AVL root rotation. The same run covers classic lessons, Graph Builder, the race, Playground, authentication, and genuine 404s. |
| HTTP, execution, and security regression | PASS | The isolated backend verified the 179-entry sitemap, expanded lesson SSR, authentication, rate limits, request caps, Java tracing, and worker failure behavior. The security report lists the remaining development dependency findings and runtime limits. |
| Build, type checking, and whitespace | PASS | Frontend Vite, backend TypeScript and JDK compilation succeeded. Type checking and `git diff --check` passed. |
| Homepage JavaScript budget | PASS | Entry and module preloads grew from 158,000 to 166,732 bytes gzip, up 8,732 bytes or 5.5%. The budget established for this verification is 175,000 bytes. The generated HTML excludes the registry, Visualizer, and Monaco editor API chunks from those preloads. |
| Large-device and production performance | BLOCKED | No production load test or device fleet was available. The local gzip check measures transfer size and the largest selected input tests measure correctness. |
| Compose and both Kubernetes overlays | PASS | Compose configuration and both Kustomize overlays rendered locally. |
| Docker runtime and image builds and scans | BLOCKED | Docker Desktop’s Linux daemon pipe was unavailable. |
| Hosted CI, Jenkins, and deployed integration | BLOCKED | No hosted workflow or deployment ran for this workspace change. PostgreSQL API behavior was exercised with isolated PGlite. Live PostgreSQL, Kubernetes, provider services, and deployment smoke checks remain unverified. |
| Repository lint | NOT APPLICABLE | The repository has no lint command. |

### Reproduction

Use the installed JDK with `java` and `javac` on PATH and a local Chrome installation.

```powershell
npm run typecheck
npm run build
npm test
npm --prefix frontend run test:browser
python scripts/generate-brand-assets.py --catalog-cards
npm audit --audit-level=high --fetch-retries=0
npm audit --omit=dev --audit-level=high --fetch-retries=0
docker compose --env-file .env.example config --quiet
kubectl kustomize k8s/overlays/aws
kubectl kustomize k8s/overlays/self-hosted
docker info --format '{{.ServerVersion}}'
git -c core.safecrlf=false diff --check
```

The browser command includes the compressed-size assertion and uses Node’s `gzipSync` over each JavaScript file referenced by the built index. The production build warns about large Monaco-related chunks on the Visualizer route. [Expansion tests](frontend/tests/expandedAlgorithms.test.ts) · [Browser and budget tests](frontend/tests/browserSmoke.test.ts) · [Security report](SECURITY_REPORT.md)

## Earlier audit results · 15 December 2026

- The baseline build and test suite passed. An additional catalog sweep found that default Grid BFS and Invert Tree failed before the fixes.
- The updated application suite passed 49 backend checks, 30 counted catalog/state tests and four legacy frontend suites covering engine behavior, algorithm cases, predictions and source-line synchronization. The separate Chromium smoke test passed on Chrome with an isolated PGlite database. The final runs recorded zero failed or skipped cases. Java tracing used the installed JDK 24 directly on Windows.
- Both Kubernetes overlays and the Compose configuration rendered. Drizzle migration metadata, the offline lockfile validation, and the diff whitespace check passed. The GitHub Actions file parsed, its production gate was checked, and all 24 shell steps passed Bash syntax checking. There is no repository lint or formatter command.
- Full npm audit passed at the high threshold with four moderate development-only findings. The production dependency scan reported zero vulnerabilities.
- Docker runtime tests and image scans were blocked by an unavailable Docker Desktop Linux daemon. Deployed PostgreSQL, EKS, Jenkins, Vercel, provider checks, backup restoration, and rollback were outside the isolated verification. No GitHub-hosted workflow or release was started.

## Algorithm reference cases

Every catalog row also checks that default input validates, execution produces ordered events with source lines, and the algorithm preserves its parsed input.

| Algorithm | Reference outcome for the default input | Result |
| --- | --- | --- |
| Linear Search | Index 4 | PASS |
| Binary Search | Index 6 | PASS |
| Two Sum II | Indices 2 and 5 | PASS |
| Reverse String | o, l, l, e, h | PASS |
| Move Zeroes | 1, 3, 12, 0, 0 | PASS |
| Remove Duplicates | Valid prefix 0, 1, 2, 3, 4 | PASS |
| Squares of a Sorted Array | 0, 1, 9, 16, 100 | PASS |
| Container With Most Water | Area 49 | PASS |
| Valid Palindrome | True | PASS |
| Bubble Sort | 11, 12, 22, 25, 34, 64, 90 | PASS |
| Insertion Sort | 5, 6, 11, 12, 13 | PASS |
| Merge Sort | 3, 9, 10, 27, 38, 43, 82 | PASS |
| Tree Height | 3 | PASS |
| Tree Traversal | Inorder 4, 2, 5, 1, 3 | PASS |
| Level Order | 1 / 2, 3 / 4, 5, 6 | PASS |
| Invert Tree | Root children swap to 7 and 2 | PASS |
| BST Search | 3 | PASS |
| Fibonacci | 8 | PASS |
| Factorial | 120 | PASS |
| Grid BFS | Target reachable | PASS |
| Reverse Linked List | 5 → 4 → 3 → 2 → 1 → null | PASS |
| Detect Cycle | True | PASS |
| Climbing Stairs | 8 | PASS |

Seeded tests compare three sorts and both searches against JavaScript references with duplicates, negatives, zero, singleton cases and misses. Additional tests check BFS shortest-path rendering and unreachable destinations, malformed and out-of-range inputs, acyclic and cyclic linked lists, invalid route identifiers, playback boundaries and cancellation. Node’s coverage run for the catalog test reported 96.39% lines, 89.93% branches and 88.79% functions in the included algorithm sources. This is catalog coverage. [Catalog tests](frontend/tests/catalogCorrectness.test.ts)

## Feature verification matrix

| Feature | Expected result | Method and actual result |
| --- | --- | --- |
| Homepage, public deep links and not-found routes | Branded, working navigation and proper route metadata | HTTP crawl/SEO tests and Chromium mobile homepage, desktop deep link, and 404 checks passed. |
| Explorer and filters | Search narrows matching algorithms and persists through URL params | Chromium verified search results and query-string updates. All filter combinations remain open. |
| Visualizer and Monaco | Default algorithm loads, editor renders, step controls activate | Catalog and engine tests passed. Chromium verified Monaco and Grid BFS playback controls. |
| Playback, state, challenges and Bug Lab | Step, snapshot, challenge and predicted state stay in sync | Engine, prediction, source-line and catalog suites passed. Rapid pan/zoom and resizing across all visual modes remain open. |
| Playground | JavaScript runs in a browser worker and renders the result | Chromium ran benign JavaScript against the built bundle. Worker availability and cancellation unit checks passed. Other language tabs are marked upcoming. |
| Race and custom graph builder | Side-by-side traces and independent BFS, DFS and Dijkstra | Race dataset parity and browser step controls passed. Chromium verified both traversal orders and a Dijkstra route with distance 9 on the weighted preset. |
| Signup, login, logout and recovery | Correct auth status, persistent session, replay handling and invalid token rejection | HTTP tests passed including concurrent signup/reset and revocation of the new credential-bound session after reset. Chromium verified signup, OTP, profile session, logout redirect and sign-in. |
| Google, email and Gemini | Provider settings, authorization and safe responses | OAuth callback error handling and Gemini gating passed. No live provider deliveries or responses were requested. |
| Profile, bookmarks, progress, snippets and challenges | Authenticated data persists and rejects unauthorized access | PGlite and HTTP checks passed. Full browser CRUD for every profile tab remains open. |
| Server execution and worker | Authenticated dispatch, real Java traces and bounded worker inputs | Local Java JDI, timeout cleanup, invalid worker input and failure-path tests passed. Other runtimes in tests use provider doubles. |
| Health, validation and abuse controls | Health is distinct from readiness, invalid requests are bounded, 429 includes retry information | HTTP tests and bounded loopback benchmark passed. |
| Theme switching, service workers and payments | Standalone feature check | NOT APPLICABLE to this checkout. |

## Performance

Vite’s homepage entry and preload scripts together measured 158,000 gzip bytes with Node’s gzip encoder, compared with 157,928 bytes measured the same way in the preceding audit. Monaco remains a lazy, comparatively large visualizer dependency. Core Web Vitals remain unmeasured.

The loopback benchmark against execution capabilities used 10 spaced requests and 140 further requests at concurrency 8. The baseline returned 10 HTTP 200s. The burst returned 109 HTTP 200s and 31 expected HTTP 429s with Retry-After. The oversized auth request returned HTTP 413. Burst throughput was 357.6 requests/s including rate-limited responses. P50 was 20.8 ms, P95 was 35.7 ms and P99 was 47.4 ms. This measures one process and a lightweight endpoint. Production throughput, CPU, database pool usage, and concurrent compiler capacity remain unmeasured.

## Commands

```sh
npm run build
npm run typecheck
npm test
npm --prefix frontend run test:browser
npm ci --offline --dry-run --ignore-scripts --no-audit --loglevel=error
npm exec --offline --workspace backend -- drizzle-kit check
npm audit --audit-level=high --fetch-retries=0
npm audit --omit=dev --fetch-retries=0
docker compose --env-file .env.example config --quiet
kubectl kustomize k8s/overlays/aws
kubectl kustomize k8s/overlays/self-hosted
git -c core.safecrlf=false diff --check
```

The load script was run with `--url http://127.0.0.1:54953 --burst 140 --concurrency 8` against an isolated Express server on an ephemeral port. The Vercel rewrite configuration was imported with `BACKEND_ORIGIN=https://api.example.test` and all three external destinations were checked from the exported values.

The catalog coverage run used `TSX_TSCONFIG_PATH=frontend/tsconfig.json` with `node --import tsx --experimental-test-coverage --test-coverage-include='frontend/src/algorithms/**/*.ts' --test frontend/tests/catalogCorrectness.test.ts`. The CI workflow was parsed with a temporary YAML package and its shell blocks were checked with `bash -n`. A narrow tracked-file scan for private-key headers and common access-key formats returned no matching paths. A full secret scanner and container scanner were unavailable locally.

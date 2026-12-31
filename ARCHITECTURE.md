# AlgoScope architecture

The [execution architecture](docs/distributed-execution.md) covers the optional queue, worker leases, deployment and lifecycle diagrams. The web image serves the built SPA and API. Its dispatcher entry point runs separately with database and Redis access. Only the isolated JDI service runs Java programs.

```mermaid
flowchart LR
    Browser["React SPA"] --> API["Express 5 API"]
    Browser --> Playback["TypeScript step engine and Zustand"]
    Browser --> JS["Browser JavaScript worker"]
    API --> PG[("PostgreSQL and Drizzle")]
    API --> Worker["Internal Java trace worker"]
    Worker --> JDI["Compiler and JDI debuggee"]
    API --> Runner["Configured Judge0 or Wandbox"]
    API --> Providers["Google, email and Gemini"]
```

The SPA supports home, explorer, algorithm visualizer, playground, Big-O race, graph builder, registration, sign-in, password recovery, profile, and fallback routes. The Explorer indexes [the catalog](ALGORITHM_INVENTORY.md). The compact [expanded metadata](backend/src/seo/expandedAlgorithms.json) feeds the frontend and backend publication paths. [The registry](frontend/src/algorithms/registry.ts) adds executable family modules when an interactive route requires them. Code references load when the TypeScript view is selected.

Algorithms produce deterministic `ExecutionStep` snapshots. The [lesson adapter](frontend/src/algorithms/lessons/lesson.ts) validates custom input and bounds trace collection. Zustand owns the current snapshot, timeline, zoom, challenges and account state. Array, tree, linked-list, grid and the shared DP and graph panels read the active snapshot. Graph Builder provides editable BFS, DFS and Dijkstra. Monaco loads with the visualizer route.

The Playground currently exposes JavaScript Run and Trace through a browser worker. The Java, Python, and C++ buttons are marked upcoming. The backend execution API separately exposes capability discovery and authenticated provider-backed runs. Java tracing needs a configured and enabled remote worker. Node never runs the submitted program in the primary API process. Java tracing uses a dedicated process tree and a bounded snapshot model.

## HTTP surfaces and ownership

| Surface | Behavior |
| --- | --- |
| `/api/live`, `/api/health` | Process liveness and database readiness |
| `/api/auth/*` | Registration and OTP, local and Google sign-in, logout, current session, profile updates, password change and recovery |
| `/api/user/*` | Owner-scoped bookmarks, progress, snippets, challenges, trace bookmarks, custom tests and analytics |
| `/api/execution/*` | Public capability discovery, authenticated run and trace |
| `/api/gemini/*` | Authenticated tutor, edge-case generation and history |
| `/robots.txt`, `/sitemap.xml`, SPA routes | Crawl discovery, route-specific metadata and static delivery |
| Worker `/health` and `/trace` | Internal health and bounded Java trace admission |

Express owns HTTP handling and Passport authentication. Zod validates request bodies, parameters, and queries. Controllers pass authenticated user IDs to services and Drizzle repositories. PostgreSQL stores accounts, OTP and reset records, bookmarks, progress, snippets, custom cases, challenge attempts, trace bookmarks and AI usage/history. Connection startup runs the checked-in migrations under a PostgreSQL advisory lock. Tests default to ephemeral PGlite, and optional PostgreSQL tests use isolated schemas.

## Delivery paths

Compose runs the unified app, PostgreSQL and optional Java capability via its private worker network. Kubernetes has an AWS ALB overlay and a self-hosted ingress overlay. Jenkins targets self-hosted installations. GitHub Actions validates and scans containers, publishes to ECR, and can deploy to EKS when explicitly enabled. Vercel is a split hosting alternative and proxies the API and crawl files to the configured Express origin.

Deployments retain the legacy `algolens` image repositories, namespace, workload selectors, secret and service names, PostgreSQL identities and volume, Java package, cookie names, OAuth popup protocol and static logo URLs. Existing Kubernetes resources, clients and stored sessions depend on those identifiers. Visible copy, logo wordmarks, metadata, social cards and package names use AlgoScope.

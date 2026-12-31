# AlgoScope expansion security report · 16 December 2026

| Verification item | Result | Evidence |
| --- | --- | --- |
| Expansion input validation | PASS | Shared validators require finite bounded inputs and exact object keys. Tests cover prototype-related keys, invalid graph weights and endpoints, oversized JSON and arrays, malformed matrix dimensions, and invalid BST ordering. |
| Execution and trace bounds | PASS | Custom JSON is capped at 16,000 characters and each run at 1,100 steps. Graph limits reach at most 18 vertices and 48 edges, with lower caps for Floyd–Warshall and maximum flow. Binary trees accept at most 63 level-order entries, AVL edits take up to 30 keys, and bitmask TSP uses at most six vertices. Tests cover representative maximum-size traces. |
| Authentication and rate limits | PASS | Local HTTP regression covered protected routes, session cookies, OTP lockout, the Gemini per-user burst limiter and scoped 10 KB and 256 KB request caps. The expanded lessons run in the browser without an execution endpoint. |
| Browser rendering and public routes | PASS | Trace values are rendered as React text. Source-controlled catalog metadata uses the existing escaped server-rendered metadata path. HTTP tests cover CSP, escaped OAuth errors, the expanded sitemap, and one expanded lesson route. |
| Existing code execution | PASS | The local suite verified Java timeout and cleanup, output limits, and worker outage without local fallback. Built-in lessons process validated data in TypeScript. |
| Production dependency audit | PASS | The npm registry scan returned zero production vulnerabilities. |
| Full dependency audit | PASS at the high threshold | Four moderate entries remain in a development dependency chain through Drizzle Kit and esbuild. The expansion adds no dependency. [GitHub advisory](https://github.com/advisories/GHSA-67mh-4wv8-2f99) |
| Container image and deployed isolation checks | BLOCKED | Docker Desktop’s Linux daemon was unavailable. Image scans, deployed worker isolation, egress enforcement, and runtime resource limits remain unverified for this change. |

The new input surface is custom JSON on lesson pages. It is checked before computation. The trace cap limits retained steps, and the individual schemas bound valid input sizes. Synchronous trace generation can still occupy the browser thread on slower devices. The playback controller can cancel obsolete playback after a trace returns.

Java tracing remains disabled in the default deployment. A local functional test verifies the controls it exercises. Hosted isolation also depends on the actual container or worker runtime and deployment configuration. [AlgoScope security notes](SECURITY.md) · [Docker Engine security](https://docs.docker.com/engine/security/)

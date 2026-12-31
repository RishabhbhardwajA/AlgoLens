# AlgoScope changelog

## 2026-12-16

- Added 156 traced lessons spanning dynamic programming, graphs, trees, data structures, sorting, greedy algorithms, string matching, and backtracking. The catalog now includes 179 registered lessons.
- Added bitmask tour reconstruction, digit DP, five stock variants, Tarjan components, Edmonds–Karp flow, and AVL rotations, insertion, and deletion.
- Added shared table and graph visualizations, adjacency list and matrix displays, related lessons, topic filters, category counts, and alphabetical sorting.
- Added lazy TypeScript code references, bounded custom input, playback reset on input and route changes, and keyboard timeline endpoints.
- Extended the core test suite with catalog-wide trace assertions, seeded comparisons, and production-bundle browser and SEO regression checks.

## 2026-12-15

- Rebranded the application and its social assets to AlgoScope. Preserved the deployed infrastructure identifiers and authentication protocol.
- Fixed the default Grid BFS and Invert Tree workflows, integer validation, reverse-list head highlighting, cycle detection for custom and acyclic lists, and playback boundary state.
- Added reference assertions for the 23 catalog entries, seeded sorting and searching tests, and a Chromium smoke test for the built app.
- Bound new sessions to credential state, capped trace request bytes, limited compiler and debugger environments, and added request correlation IDs.
- Made Vercel routing environment-driven. Added Kubernetes workload token restrictions, Compose worker process controls, opt-in Java tracing and deployment gates, and EKS image rollback on release failure.

See [the prior audit](docs/production-audit-2026-12-12.md) for the preceding baseline and its fixes.

# AlgoScope algorithm expansion · 16 December 2026

AlgoScope grew from **23 to 179 registered lessons and operations**. The 156 additions each have an interactive trace and a checked reference example. The existing Graph Builder’s BFS, DFS and Dijkstra remain available outside the count. Every registry ID counts once. Lessons such as Manacher and interval DP teach different algorithms for the same problem. Ordered and unordered coin counts have distinct semantics.

| Category | Original | Added | Total |
| --- | ---: | ---: | ---: |
| Dynamic Programming | 1 | 62 | 63 |
| Graphs | 1 | 19 | 20 |
| Trees | 5 | 29 | 34 |
| Arrays | 2 | 10 | 12 |
| Sorting | 3 | 7 | 10 |
| Recursion | 2 | 11 | 13 |
| Greedy | 0 | 9 | 9 |
| Strings | 0 | 6 | 6 |
| Number Theory | 0 | 3 | 3 |
| Two Pointer | 7 | 0 | 7 |
| Linked List | 2 | 0 | 2 |
| **Total** | **23** | **156** | **179** |

The [inventory](ALGORITHM_INVENTORY.md) lists every original and added lesson with its approach and verification status.

## Implementation and fixes

- A shared metadata catalog feeds the Explorer, frontend registry, server publication routes, and the refreshed homepage and Explorer preview cards. Explorer offers name and keyword search, filter combinations, per-category counts, and alphabetical sorting. Lesson guidance includes related links. [Catalog](backend/src/seo/expandedAlgorithms.json) · [Explorer](frontend/src/pages/Explorer.tsx) · [Server catalog](backend/src/seo/seoCatalog.ts) · [Preview generator](scripts/generate-brand-assets.py)
- Lesson family modules compute answers and record snapshots through a shared adapter. The table renderer highlights active and dependency cells and displays graph state plus two adjacency views. Binary-tree lessons reuse the node and edge renderer. Code panels display synchronized pseudocode and lazily load the TypeScript family source. [Lesson modules](frontend/src/algorithms/lessons) · [Trace renderer](frontend/src/visualizers/TraceTableVisualizer.tsx) · [Code panel](frontend/src/components/CodeEditor/CodeEditorPanel.tsx)
- Input edits and route changes clear obsolete playback. The slider supports Home and End and handles each arrow press once. Tests caught an overly narrow LIS input range, traversal-dependent component member ordering, ambiguous Explorer control labels, and duplicate keyboard stepping. [Playback controller](frontend/src/engine/useExecutionController.ts) · [Playback controls](frontend/src/components/ExecutionControls/ExecutionControls.tsx)
- The standard frontend test command exercises the expanded catalog in GitHub Actions and Jenkins. Browser and HTTP tests cover representative new lessons, discovery, the sitemap and route metadata. [Algorithm tests](frontend/tests/expandedAlgorithms.test.ts) · [Browser smoke](frontend/tests/browserSmoke.test.ts) · [HTTP tests](backend/tests/api.test.ts)
- The follow-up adds the remaining named DP topics, including bitmask tour reconstruction and five stock variants. Graph additions cover grid search, Tarjan components, and Edmonds–Karp flow. Tree additions expose four rotations and trace height and balance through AVL insertion and deletion. [Advanced DP](frontend/src/algorithms/lessons/dpAdvanced.ts) · [Optimization DP](frontend/src/algorithms/lessons/dpOptimization.ts) · [Graph operations](frontend/src/algorithms/lessons/graphAdvanced.ts) · [AVL operations](frontend/src/algorithms/lessons/treeAvl.ts)

## Remaining scope

- The numeric target is met. Some named algorithms remain pending. Graph backlog includes A*, bidirectional BFS, additional cycle variants, Dinic and matching, Eulerian and Hamiltonian paths, and further DSU applications. Tree backlog includes specialized views and traversals, further BST queries, red-black trees, B-trees, lazy propagation, binary lifting, and heavy-light decomposition. Additional backlog includes Sudoku, Knight’s Tour, Huffman coding, and meet-in-the-middle.
- Most new lessons publish one approach. Complete recursion, memoization, tabulation, and space-optimized comparisons, cache-hit traces, and call trees remain open. The new code references are TypeScript family modules. New Java, JavaScript, Python, and C++ snippet sets are pending.
- New graph lessons accept editable JSON with per-lesson graph semantics. The separate Graph Builder provides interactive editing. The two interfaces currently have independent input state. Heap and segment-tree lessons use level tables, and trie lessons use parent-relationship tables.
- Browser traces use bounded synchronous generation and retained snapshots. Large-input workers, large-scale visualization, and production load evidence remain open. Deployment and security limitations are recorded in the [test report](TEST_REPORT.md) and [security report](SECURITY_REPORT.md).

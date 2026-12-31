# AlgoScope algorithm inventory

## Expansion checklist

- [x] Identify and preserve the 23 existing registered lessons.
- [x] Validate the pre-expansion build, regression suite, and deployment renders.
- [x] Integrate reusable trace state, catalog metadata, and route discovery.
- [x] Add and verify bounded dynamic programming lessons.
- [x] Add and verify bounded graph, tree, and general DSA lessons.
- [x] Verify local input and service bounds and render deployment configuration.
- [x] Record the verified count and remaining scope.
- [ ] Run container image checks and hosted pipelines.

## Starting catalog

Each entry below is implemented, has an interactive trace, and is covered by the existing catalog reference suite. Languages are code examples. Playback uses the app’s TypeScript trace engine.

| Lesson | Category · subcategory | Difficulty | Approach | Examples |
| --- | --- | --- | --- | --- |
| Linear Search | Arrays · search | Easy | Sequential scan | TypeScript, Python, Java, C++ |
| Binary Search | Arrays · sorted search | Easy | Interval halving | TypeScript, Python, Java, C++ |
| Two Sum II | Two Pointer · sorted search | Easy | Opposing pointers | TypeScript, Python, Java, C++ |
| Reverse String | Two Pointer · strings | Easy | In-place swaps | TypeScript, Python, Java, C++ |
| Move Zeroes | Two Pointer · stable partition | Easy | Read and write indices | TypeScript, Python, Java, C++ |
| Remove Duplicates | Two Pointer · sorted arrays | Easy | Write unique prefix | TypeScript, Python, Java, C++ |
| Squares of a Sorted Array | Two Pointer · sorted arrays | Easy | Fill from the largest magnitude | TypeScript, Python, Java, C++ |
| Container With Most Water | Two Pointer · optimization | Medium | Move the shorter wall | TypeScript, Python, Java, C++ |
| Valid Palindrome | Two Pointer · strings | Easy | Compare inward | TypeScript, Python, Java, C++ |
| Bubble Sort | Sorting · comparison | Easy | Adjacent swaps | TypeScript, Python, Java, C++ |
| Insertion Sort | Sorting · comparison | Easy | Sorted prefix | TypeScript, Python, Java, C++ |
| Merge Sort | Sorting · divide and conquer | Medium | Recursive merge | TypeScript, Python, Java, C++ |
| Tree Height | Trees · depth | Easy | Recursive height | TypeScript, Python, Java, C++ |
| Tree Traversal | Trees · binary traversal | Easy | Recursive preorder, inorder, and postorder | TypeScript, Python, Java, C++ |
| Level Order | Trees · binary traversal | Medium | Breadth-first queue | TypeScript, Python, Java, C++ |
| Invert Tree | Trees · binary transformation | Easy | Recursive child swaps | TypeScript, Python, Java, C++ |
| BST Search | Trees · BST lookup | Easy | Ordered descent | TypeScript, Python, Java, C++ |
| Fibonacci | Recursion · recurrence | Easy | Recursive call tree | TypeScript, Python, Java, C++ |
| Factorial | Recursion · recurrence | Easy | Recursive call stack | TypeScript, Python, Java, C++ |
| Grid BFS | Graphs · grid reachability | Medium | FIFO search and parent reconstruction | TypeScript, Python, Java, C++ |
| Reverse Linked List | Linked List · pointers | Easy | Iterative reversal | TypeScript, Python, Java, C++ |
| Linked List Cycle | Linked List · cycle detection | Easy | Floyd’s two pointers | TypeScript, Python, Java, C++ |
| Climbing Stairs | Dynamic Programming · 1D | Easy | Recursion-to-tabulation lesson | TypeScript, Python, Java, C++ |

The [Graph Builder](frontend/src/pages/GraphBuilder.tsx) also provides BFS, DFS, and Dijkstra for editable graphs. These operations are tracked separately because they are not registered lessons. Existing language snippets are carried forward as examples. Previous coverage verifies registered trace output, rather than independently compiling every snippet.

## Expanded catalog

Every row is implemented in TypeScript and covered by a default reference case and deterministic trace assertions. The visualizer displays synchronized pseudocode and the TypeScript reference. Each lesson’s Complexity panel lists its input constraints. Expensive searches use deliberately small inputs.

| Lesson | Category · subcategory | Difficulty | Approach | Trace | Test |
| --- | --- | --- | --- | --- | --- |
| Min Cost Climbing Stairs | Dynamic Programming · 1D DP | Easy | Find the least cost of reaching the top by taking one or two stairs. | State table | PASS |
| House Robber | Dynamic Programming · 1D DP | Medium | Find the best sum without choosing adjacent houses. | State table | PASS |
| House Robber II | Dynamic Programming · 1D DP | Medium | Solve the non-adjacent selection problem on a circle. | State table | PASS |
| Decode Ways | Dynamic Programming · 1D DP | Medium | Count valid letter decodings of a digit string. | State table | PASS |
| Maximum Subarray (Kadane) | Dynamic Programming · 1D DP | Medium | Find the highest sum over a nonempty contiguous subarray. | State table | PASS |
| Maximum Product Subarray | Dynamic Programming · 1D DP | Medium | Track the smallest and largest products ending at each index. | State table | PASS |
| Perfect Squares | Dynamic Programming · 1D DP | Medium | Find the minimum number of squares whose sum is n. | State table | PASS |
| Integer Break | Dynamic Programming · 1D DP | Medium | Split an integer into at least two positive parts to maximize the product. | State table | PASS |
| Word Break | Dynamic Programming · 1D DP | Medium | Determine whether dictionary words can cover an entire string. | State table | PASS |
| Delete and Earn | Dynamic Programming · 1D DP | Medium | Aggregate equal values and choose non-adjacent value buckets. | State table | PASS |
| Longest Increasing Subsequence | Dynamic Programming · Subsequence DP | Medium | Find the length of a strictly increasing subsequence. | State table | PASS |
| Longest Decreasing Subsequence | Dynamic Programming · Subsequence DP | Medium | Find the length of a strictly decreasing subsequence. | State table | PASS |
| Number of Longest Increasing Subsequences | Dynamic Programming · Subsequence DP | Medium | Count index-distinct subsequences of maximum increasing length. | State table | PASS |
| Longest Bitonic Subsequence | Dynamic Programming · Subsequence DP | Medium | Find the longest subsequence that increases then decreases around a peak. | State table | PASS |
| Largest Divisible Subset | Dynamic Programming · Subsequence DP | Medium | Reconstruct a maximum divisibility chain of positive integers. | State table | PASS |
| 0/1 Knapsack | Dynamic Programming · Knapsack | Medium | Maximize value when each item may be taken once. | State table | PASS |
| Unbounded Knapsack | Dynamic Programming · Knapsack | Medium | Maximize value when each item may be taken repeatedly. | State table | PASS |
| Subset Sum | Dynamic Programming · Subset DP | Medium | Test whether a subset reaches the requested sum. | State table | PASS |
| Equal Sum Partition | Dynamic Programming · Subset DP | Medium | Check whether nonnegative values split into two groups of equal sum. | State table | PASS |
| Count of Subsets With Given Sum | Dynamic Programming · Subset DP | Medium | Count index-distinct subsets that reach the target. | State table | PASS |
| Minimum Subset Sum Difference | Dynamic Programming · Subset DP | Medium | Find the closest possible sums of two groups. | State table | PASS |
| Target Sum | Dynamic Programming · Subset DP | Medium | Count plus and minus assignments with the requested total. | State table | PASS |
| Coin Change — Minimum Coins | Dynamic Programming · Coin DP | Medium | Find the fewest coins needed for an exact amount. | State table | PASS |
| Coin Change — Number of Ways | Dynamic Programming · Coin DP | Medium | Count unordered combinations of coin denominations. | State table | PASS |
| Rod Cutting | Dynamic Programming · Knapsack | Medium | Maximize revenue for an exact rod length using available prices. | State table | PASS |
| Combination Sum IV | Dynamic Programming · Coin DP | Medium | Count ordered sequences whose values sum to the target. | State table | PASS |
| Longest Common Subsequence | Dynamic Programming · String DP | Medium | Find the maximum common subsequence length of two strings. | State table | PASS |
| Longest Common Substring | Dynamic Programming · String DP | Medium | Find the maximum length of a contiguous match. | State table | PASS |
| Edit Distance | Dynamic Programming · String DP | Hard | Minimize unit-cost insertions deletions and substitutions. | State table | PASS |
| Distinct Subsequences | Dynamic Programming · String DP | Hard | Count ways to match a target as a subsequence of the source. | State table | PASS |
| Shortest Common Supersequence | Dynamic Programming · String DP | Hard | Reconstruct a shortest string containing both inputs as subsequences. | State table | PASS |
| Longest Palindromic Subsequence | Dynamic Programming · Interval DP | Medium | Find the longest palindromic subsequence by shrinking intervals. | State table | PASS |
| Longest Palindromic Substring | Dynamic Programming · Interval DP | Medium | Find the longest contiguous palindrome using interval states. | State table | PASS |
| Minimum Insertions to Make a Palindrome | Dynamic Programming · Interval DP | Hard | Find the fewest inserted characters needed to make a palindrome. | State table | PASS |
| Interleaving String | Dynamic Programming · String DP | Medium | Check whether a string merges two sequences without changing their order. | State table | PASS |
| Wildcard Matching | Dynamic Programming · String DP | Hard | Match a full string with one-character and arbitrary-length wildcards. | State table | PASS |
| Regular Expression Matching | Dynamic Programming · String DP | Hard | Match a full string with literals dot and repetition using a table. | State table | PASS |
| Unique Paths | Dynamic Programming · Grid DP | Medium | Count right-and-down paths across a rectangular grid. | State table | PASS |
| Unique Paths II | Dynamic Programming · Grid DP | Medium | Count paths across a grid with blocked cells. | State table | PASS |
| Minimum Path Sum | Dynamic Programming · Grid DP | Medium | Minimize the total over right-and-down paths. | State table | PASS |
| Triangle Minimum Path Sum | Dynamic Programming · Grid DP | Medium | Find a minimum path from the top of a triangle to its base. | State table | PASS |
| Dungeon Game | Dynamic Programming · Grid DP | Hard | Find the least starting health needed to maintain positive health. | State table | PASS |
| Maximum Falling Path Sum | Dynamic Programming · Grid DP | Medium | Maximize a top-to-bottom path with at most one column shift each row. | State table | PASS |
| Maximal Square | Dynamic Programming · Grid DP | Medium | Find the area of the largest square of ones. | State table | PASS |
| Count Square Submatrices | Dynamic Programming · Grid DP | Medium | Count all square submatrices containing only ones. | State table | PASS |
| Cherry Pickup II | Dynamic Programming · Grid DP | Hard | Maximize two robots’ combined collection while counting shared cells once. | State table | PASS |
| Matrix Chain Multiplication | Dynamic Programming · Interval DP | Hard | Choose the parenthesization that minimizes scalar multiplications. | State table | PASS |
| Burst Balloons | Dynamic Programming · Interval DP | Hard | Optimize an interval by choosing the final balloon to burst. | State table | PASS |
| Minimum Cost to Cut a Stick | Dynamic Programming · Interval DP | Hard | Choose cut order to minimize the total length cut. | State table | PASS |
| Weighted Interval Scheduling | Dynamic Programming · 1D DP | Hard | Select a maximum-value set of compatible intervals. | State table | PASS |
| Connected Components | Graphs · Graph traversal | Medium | Group all vertices reachable in an undirected graph. | Graph and state table | PASS |
| Bipartite Graph | Graphs · Graph traversal | Medium | Two-color every component and detect a conflicting edge. | Graph and state table | PASS |
| Kahn’s Topological Sort | Graphs · Graph ordering | Medium | Remove zero-indegree vertices to order a directed graph. | Graph and state table | PASS |
| Bellman–Ford | Graphs · Shortest paths | Hard | Relax directed edges and detect reachable negative cycles. | Graph and state table | PASS |
| Floyd–Warshall | Graphs · Shortest paths | Hard | Compute distances for all ordered vertex pairs by adding intermediates. | Graph and state table | PASS |
| 0–1 BFS | Graphs · Shortest paths | Medium | Compute shortest paths using a deque for edges weighted zero or one. | Graph and state table | PASS |
| Kruskal’s Algorithm | Graphs · Spanning forests | Medium | Build a minimum spanning forest by merging disjoint components. | Graph and state table | PASS |
| Prim’s Algorithm | Graphs · Spanning forests | Medium | Grow a minimum spanning forest one cheapest frontier vertex at a time. | Graph and state table | PASS |
| Kosaraju’s Algorithm | Graphs · Strong connectivity | Hard | Find strongly connected components using finishing order and the transpose. | Graph and state table | PASS |
| Bridges in a Graph | Graphs · Low-link analysis | Hard | Find undirected edges whose removal increases component count. | Graph and state table | PASS |
| Articulation Points | Graphs · Low-link analysis | Hard | Find vertices whose removal disconnects their component. | Graph and state table | PASS |
| Shortest Path in a DAG | Graphs · Shortest paths | Medium | Relax reachable edges in topological order even when weights are negative. | Graph and state table | PASS |
| Minimum Depth of a Binary Tree | Trees · Binary tree traversal | Easy | Find the first leaf reached in breadth-first order. | Node and edge highlights | PASS |
| Diameter of a Binary Tree | Trees · Tree DP | Easy | Combine subtree heights to find the longest path by edge count. | Node and edge highlights | PASS |
| Binary Tree Maximum Path Sum | Trees · Tree DP | Hard | Combine positive child gains and track the best nonempty path. | Node and edge highlights | PASS |
| Balanced Binary Tree | Trees · Tree DP | Easy | Check the height difference at every subtree. | Node and edge highlights | PASS |
| Symmetric Tree | Trees · Binary tree traversal | Easy | Compare mirrored pairs of nodes. | Node and edge highlights | PASS |
| Zigzag Level Order | Trees · Binary tree traversal | Medium | Traverse levels and alternate the displayed direction. | Node and edge highlights | PASS |
| Binary Tree Right Side View | Trees · Binary tree traversal | Medium | Select the rightmost node at each depth. | Node and edge highlights | PASS |
| Validate Binary Search Tree | Trees · BST operations | Medium | Check every node against its inherited strict value bounds. | Node and edge highlights | PASS |
| Kth Smallest in a BST | Trees · BST operations | Medium | Count nodes in inorder until the requested rank. | Node and edge highlights | PASS |
| BST Insertion | Trees · BST operations | Medium | Descend through ordered comparisons and attach a new leaf. | Node and edge highlights | PASS |
| BST Deletion | Trees · BST operations | Medium | Remove a node and reconnect its children without violating BST order. | Node and edge highlights | PASS |
| Balanced BST Construction | Trees · BST operations | Easy | Use sorted midpoints to construct a balanced BST. | Node and edge highlights | PASS |
| Selection Sort | Sorting · Comparison Sort | Easy | Select the smallest unsorted element for each position. | State table | PASS |
| Quick Sort | Sorting · Comparison Sort | Medium | Partition the array and sort the resulting ranges. | State table | PASS |
| Heap Sort | Sorting · Heap | Medium | Build a max heap and move maxima to the sorted suffix. | State table | PASS |
| Counting Sort | Sorting · Distribution Sort | Medium | Count integer occurrences and write them in value order. | State table | PASS |
| Radix Sort | Sorting · Distribution Sort | Medium | Stably sort nonnegative integers one digit at a time. | State table | PASS |
| Bucket Sort | Sorting · Distribution Sort | Medium | Distribute values into ranges then sort and concatenate those buckets. | State table | PASS |
| Shell Sort | Sorting · Comparison Sort | Medium | Perform insertion sorting on progressively smaller gaps. | State table | PASS |
| Lower Bound | Arrays · Binary Search | Easy | Find the first index whose value is at least the target. | State table | PASS |
| Upper Bound | Arrays · Binary Search | Easy | Find the first index whose value exceeds the target. | State table | PASS |
| Rotated Sorted Array Search | Arrays · Binary Search | Medium | Use the sorted half of a rotated array to locate a target. | State table | PASS |
| Binary Search on Answer — Shipping Capacity | Arrays · Binary Search | Medium | Find the minimum capacity that ships ordered packages by a deadline. | State table | PASS |
| Quickselect | Arrays · Order Statistics | Medium | Keep only the partition that contains the requested order statistic. | State table | PASS |
| Sliding Window Maximum | Arrays · Monotonic Queue | Hard | Keep descending candidates to report the maximum of every window. | State table | PASS |
| Next Greater Element to the Right | Arrays · Monotonic Stack | Medium | Resolve each value when a greater value appears to its right. | State table | PASS |
| Prefix Sum Range Queries | Arrays · Prefix Sum | Easy | Answer inclusive range sums using prefix differences. | State table | PASS |
| Difference Array Range Updates | Arrays · Difference Array | Medium | Encode range additions as two boundary edits and reconstruct the array. | State table | PASS |
| Sparse Table — Range Minimum | Arrays · Static Range Queries | Hard | Precompute power-of-two ranges and answer idempotent minimum queries. | State table | PASS |
| Activity Selection | Greedy · Interval Greedy | Medium | Maximize the number of compatible intervals by choosing earliest finishes. | State table | PASS |
| Fractional Knapsack | Greedy · Ratio Greedy | Medium | Fill capacity in descending value-density order. | State table | PASS |
| Job Sequencing With Deadlines | Greedy · Scheduling | Medium | Schedule profitable single-slot jobs at their latest available time. | State table | PASS |
| Jump Game | Greedy · Reachability | Medium | Track the furthest reachable index. | State table | PASS |
| Jump Game II | Greedy · Reachability | Medium | Count jumps by advancing across successive reachability frontiers. | State table | PASS |
| Gas Station | Greedy · Circular Greedy | Medium | Use deficit resets to find a viable start for a circular route. | State table | PASS |
| Minimum Platforms | Greedy · Sweep Line | Medium | Find the maximum number of overlapping arrivals and departures. | State table | PASS |
| Minimum Number of Arrows | Greedy · Interval Greedy | Medium | Choose interval endpoints that cover as many closed intervals as possible. | State table | PASS |
| Candy Distribution | Greedy · Two-pass Greedy | Hard | Satisfy higher-rated neighbor constraints from both directions. | State table | PASS |
| Knuth–Morris–Pratt | Strings · String Matching | Medium | Reuse border lengths to find overlapping pattern occurrences. | State table | PASS |
| Rabin–Karp | Strings · Rolling Hash | Medium | Roll a window hash and verify every matching candidate. | State table | PASS |
| Z Algorithm | Strings · String Matching | Medium | Reuse the current prefix-match window to compute prefix matches. | State table | PASS |
| Manacher’s Algorithm | Strings · Palindrome Search | Hard | Reuse mirrored radii to find a longest palindromic substring. | State table | PASS |
| Boyer–Moore — Bad Character | Strings · String Matching | Hard | Skip alignments using the mismatched character’s last pattern position. | State table | PASS |
| Longest Common Prefix | Strings · Prefix Matching | Easy | Shrink the shared prefix as each word is examined. | State table | PASS |
| Subsets | Recursion · Backtracking | Medium | Enumerate every subset of distinct values. | State table | PASS |
| Distinct Subsets | Recursion · Backtracking | Medium | Skip equal sibling choices to enumerate unique subsets. | State table | PASS |
| Permutations | Recursion · Backtracking | Medium | Choose each unused value to enumerate permutations. | State table | PASS |
| Unique Permutations | Recursion · Backtracking | Medium | Guard equal sibling choices to avoid duplicate permutations. | State table | PASS |
| Combination Sum | Recursion · Backtracking | Medium | Explore reusable candidates without reordering combinations. | State table | PASS |
| Combination Sum II | Recursion · Backtracking | Medium | Use each index once and avoid duplicate sibling choices. | State table | PASS |
| Combination Sum III | Recursion · Backtracking | Medium | Choose distinct digits with fixed size and sum. | State table | PASS |
| N-Queens | Recursion · Backtracking | Hard | Place queens while excluding occupied columns and diagonals. | State table | PASS |
| Generate Parentheses | Recursion · Backtracking | Medium | Explore valid opening and closing choices without invalid prefixes. | State table | PASS |
| Tower of Hanoi | Recursion · Recursion | Easy | Move a stack by recursively moving its smaller stack. | State table | PASS |
| Word Search | Recursion · Backtracking | Medium | Find a word through adjacent grid cells without reusing a cell. | State table | PASS |
| Min-Heap Construction | Trees · Heap | Medium | Build a min heap by sifting internal nodes downward. | State table | PASS |
| Min-Heap Insertion | Trees · Heap | Easy | Append a value and bubble it upward to restore heap order. | State table | PASS |
| Min-Heap Extract Minimum | Trees · Heap | Medium | Replace the root with the last value and sift it downward. | State table | PASS |
| Segment Tree Construction | Trees · Range Trees | Medium | Build a range-sum tree by combining adjacent segments. | State table | PASS |
| Segment Tree Range Query | Trees · Range Trees | Medium | Decompose a range sum into covered segments. | State table | PASS |
| Segment Tree Point Update | Trees · Range Trees | Medium | Propagate a leaf edit back through affected intervals. | State table | PASS |
| Fenwick Tree — Prefix Sum | Trees · Range Trees | Medium | Sum disjoint binary-indexed prefix chunks. | State table | PASS |
| Trie Insertion | Trees · Trie | Medium | Add missing character links and mark the end of a word. | State table | PASS |
| Trie Search | Trees · Trie | Easy | Follow character branches and require a terminal node. | State table | PASS |
| Trie Prefix Search | Trees · Trie | Easy | Verify that every character of a prefix has a corresponding branch. | State table | PASS |
| Trie Deletion | Trees · Trie | Medium | Clear a terminal marker and prune only unused leaf branches. | State table | PASS |
| Euclidean Algorithm | Number Theory · Arithmetic | Easy | Replace the larger operand with its remainder until the second operand is zero. | State table | PASS |
| Sieve of Eratosthenes | Number Theory · Prime Numbers | Easy | Mark multiples of each surviving prime. | State table | PASS |
| Fast Exponentiation | Number Theory · Arithmetic | Easy | Use exponent bits to decide which squared powers to multiply. | State table | PASS |
| Frog Jump | Dynamic Programming · Reachability | Hard | Track allowed previous jumps at each stone. | State table | PASS |
| Cherry Pickup | Dynamic Programming · Grid DP | Hard | Coordinate the outbound route and the reversed return to collect cherries once. | State table | PASS |
| Palindrome Partitioning II | Dynamic Programming · String DP | Hard | Use palindromic suffixes to minimize cuts in each prefix. | State table | PASS |
| Boolean Parenthesization | Dynamic Programming · Interval DP | Hard | Count true and false parenthesizations by the last operator. | State table | PASS |
| Egg Dropping | Dynamic Programming · State-space DP | Hard | Count floors distinguishable with a fixed number of eggs and moves. | State table | PASS |
| Traveling Salesman — Bitmask DP | Dynamic Programming · Bitmask DP | Hard | Compute an optimal tour and reconstruct it from visited-set states. | State table | PASS |
| Digit DP — Bounded Digit Sum | Dynamic Programming · Digit DP | Hard | Count bounded integers with the requested digit sum. | State table | PASS |
| Stock Profit — One Transaction | Dynamic Programming · Stock DP | Easy | Find the best profit under a single completed trade. | State table | PASS |
| Stock Profit — Unlimited Transactions | Dynamic Programming · Stock DP | Medium | Compare cash and holding states across unrestricted trades. | State table | PASS |
| Stock Profit — Two Transactions | Dynamic Programming · Stock DP | Hard | Track profit with at most two completed sales. | State table | PASS |
| Stock Profit With Transaction Fee | Dynamic Programming · Stock DP | Medium | Apply the sale fee in the transition from holding to cash. | State table | PASS |
| Stock Profit With Cooldown | Dynamic Programming · Stock DP | Medium | Enforce a rest day after each sale before buying again. | State table | PASS |
| Flood Fill | Graphs · Grid BFS | Easy | Replace a connected region of the starting color. | State table | PASS |
| Number of Islands | Graphs · Grid BFS | Medium | Count orthogonally connected land components. | State table | PASS |
| Rotting Oranges | Graphs · Multi-source BFS | Medium | Spread from every rotten orange in simultaneous layers. | State table | PASS |
| Shortest Path in a Binary Matrix | Graphs · Grid BFS | Medium | Find a shortest clear path with eight-direction movement. | State table | PASS |
| Number of Provinces | Graphs · Adjacency matrix | Medium | Follow matrix neighbors to label connected provinces. | State table | PASS |
| Tarjan’s Strongly Connected Components | Graphs · Low-link analysis | Hard | Use one DFS and an active stack to identify strongly connected components. | Graph and state table | PASS |
| Edmonds–Karp Maximum Flow | Graphs · Network flow | Hard | Augment along shortest residual paths and report a minimum cut. | Graph and state table | PASS |
| BST Left Rotation | Trees · Tree Rotations | Medium | Promote the right child while preserving the inorder ordering. | Node and edge highlights | PASS |
| BST Right Rotation | Trees · Tree Rotations | Medium | Promote the left child while preserving the inorder ordering. | Node and edge highlights | PASS |
| BST Left–Right Rotation | Trees · Tree Rotations | Medium | Rotate the left child left and then rotate the root right. | Node and edge highlights | PASS |
| BST Right–Left Rotation | Trees · Tree Rotations | Medium | Rotate the right child right and then rotate the root left. | Node and edge highlights | PASS |
| AVL Tree Insertion | Trees · Self-balancing Trees | Hard | Restore AVL balance on the edited search path after insertion. | Node and edge highlights | PASS |
| AVL Tree Deletion | Trees · Self-balancing Trees | Hard | Remove a key and rebalance every affected ancestor. | Node and edge highlights | PASS |

The [implementation modules](frontend/src/algorithms/lessons) contain the trace-producing TypeScript for every new entry. The [reference suite](frontend/tests/expandedAlgorithms.test.ts) covers the full set. See the [expansion report](ALGORITHM_EXPANSION_REPORT.md) for outstanding briefs and the [test report](TEST_REPORT.md) for verification scope.

import assert from "node:assert/strict";
import { test } from "node:test";
import { getAlgorithm, getAllAlgorithms } from "../src/algorithms/registry";
import { EXPANDED_META } from "../src/data/expandedCatalog";
import { ALGORITHM_META } from "../src/data/algorithmMeta";
import { TRACE_STEP_LIMIT } from "../src/algorithms/lessons/lesson";
import { useExecutionStore } from "../src/engine/useExecutionController";
import { parseTreeInput, type TreeNode } from "../src/utils/treeParser";

const added = getAllAlgorithms().filter((entry) => entry.lesson);

test("published catalog, SEO metadata and registered lessons have the same unique IDs", () => {
  assert.deepEqual(added.map(({ id }) => id).sort(), EXPANDED_META.map(({ id }) => id).sort());
  const ids = ALGORITHM_META.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.sort(), getAllAlgorithms().map(({ id }) => id).sort());
});

for (const entry of added) {
  test(`${entry.id} matches its reference example with deterministic valid trace states`, () => {
    const input = entry.parseInput(entry.defaultInput);
    const copy = structuredClone(input);
    assert.equal(entry.validateInput(input).valid, true);
    const steps = entry.execute(input);
    assert.deepEqual(steps[steps.length - 1].returnValue, entry.lesson?.exampleOutput);
    assert.deepEqual(input, copy);
    assert.deepEqual(entry.execute(input), steps);
    assert.ok(steps.length > 0 && steps.length <= TRACE_STEP_LIMIT);
    const maxLine = (entry.sourceCode as string).split("\n").length;
    for (const [index, { id, line, event, visualizationState }] of steps.entries()) {
      assert.equal(id, index + 1);
      assert.ok(line >= 1 && line <= maxLine);
      assert.equal(event.line, line);
      assert.equal(visualizationState.type, entry.visualizationType);
      if (visualizationState.type === "trace-table") {
        const { table, graph } = visualizationState;
        for (const point of [table.active, ...(table.dependencies ?? [])]) {
          if (!point) continue;
          const [r, c] = point;
          assert.ok(r >= 0 && r < table.values.length && c >= 0 && c < table.values[r].length);
        }
        assert.ok(table.values.flat().every((cell) => typeof cell !== "number" || Number.isFinite(cell)));
        if (graph?.activeEdge !== undefined && graph.activeEdge !== -1) assert.ok(graph.edges[graph.activeEdge]);
      }
      if (visualizationState.type === "tree") {
        const ids = new Set(visualizationState.nodes.map((node) => node.id));
        assert.equal(ids.size, visualizationState.nodes.length);
        assert.ok(visualizationState.edges.every((edge) => ids.has(edge.source) && ids.has(edge.target)));
      }
    }
  });
}

function execute(id: string, sample: unknown) {
  const entry = getAlgorithm(id)!;
  assert.ok(entry, id);
  const input = entry.parseInput(JSON.stringify(sample));
  assert.equal(entry.validateInput(input).valid, true, `${id}: ${JSON.stringify(sample)}`);
  const steps = entry.execute(input);
  return steps[steps.length - 1].returnValue;
}

let seed = 822891;
function random(max: number): number {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return (seed >>> 12) % max;
}

test("subset, partition and signed DP agree with brute force, including zeros", () => {
  for (let round = 0; round < 30; round++) {
    const values = Array.from({ length: random(7) }, () => random(5));
    const target = random(12), sum = values.reduce((a, b) => a + b, 0);
    const sums = Array.from({ length: 2 ** values.length }, (_, mask) =>
      values.reduce((acc, val, i) => acc + (mask & (1 << i) ? val : 0), 0));
    assert.equal(execute("count-subsets-with-given-sum", { values, target }), sums.filter((s) => s === target).length);
    assert.equal(execute("subset-sum", { values, target }), sums.includes(target));
    assert.equal(execute("target-sum", { values, target }), sums.filter((s) => 2 * s - sum === target).length);
    assert.equal(execute("minimum-subset-sum-difference", values), Math.min(...sums.map((s) => Math.abs(2 * s - sum))));
  }
});

test("Prim and Kruskal agree with an exhaustive small-graph forest oracle", () => {
  for (let round = 0; round < 30; round++) {
    const vertices = 4;
    const edges = Array.from({ length: 6 }, () => [random(vertices), random(vertices), random(15) - 7]);
    function oracle(chosen: number[][]) {
      const groups = Array.from({ length: vertices }, (_, i) => i);
      let weight = 0;
      for (const [from, to, cost] of chosen) {
        if (groups[from] === groups[to]) return null;
        const previous = groups[from], replacement = groups[to];
        for (let i = 0; i < vertices; i++) if (groups[i] === previous) groups[i] = replacement;
        weight += cost;
      }
      return { components: new Set(groups).size, weight };
    }
    const candidates = Array.from({ length: 1 << edges.length }, (_, set) =>
      oracle(edges.filter((_, i) => set & (1 << i)))).filter((result) => result !== null);
    candidates.sort((a, b) => a.components - b.components || a.weight - b.weight);
    assert.deepEqual(execute("prim", { vertices, edges }), candidates[0]);
    assert.deepEqual(execute("kruskal", { vertices, edges }), candidates[0]);
  }
});

test("single-source distances match Floyd–Warshall and respect reachable negative cycles", () => {
  for (let round = 0; round < 30; round++) {
    const vertices = 5;
    const edges = Array.from({ length: 8 }, () => [random(vertices), random(vertices), random(2)]);
    const source = random(vertices);
    const matrix = execute("floyd-warshall", { vertices, edges }) as { distances: unknown[][] };
    assert.deepEqual(execute("bellman-ford", { vertices, edges, source }), { distances: matrix.distances[source], negativeCycle: false });
    assert.deepEqual(execute("zero-one-bfs", { vertices, edges, source }), matrix.distances[source]);
  }
  assert.deepEqual(execute("bellman-ford", { vertices: 4, edges: [[0, 1, 2], [2, 3, -2], [3, 2, 1]], source: 0 }),
    { distances: [0, 2, null, null], negativeCycle: false });
  assert.deepEqual(execute("bellman-ford", { vertices: 3, edges: [[0, 1, 1], [1, 2, -2], [2, 1, 0]], source: 0 }),
    { distances: null, negativeCycle: true });
  assert.equal(execute("kahn-topological-sort", { vertices: 2, edges: [[0, 1], [1, 0]] }), null);
  assert.deepEqual(execute("bridges", { vertices: 3, edges: [[0, 1], [0, 1], [1, 2]] }), [[1, 2]]);
});

test("bounded inputs reject invalid schemas without blocking the largest valid lesson traces", () => {
  const tests: [string, unknown][] = [
    ["house-robber", Array(37).fill(1)], ["minimum-path-sum", [[1, 2], [1]]],
    ["zero-one-bfs", { vertices: 2, edges: [[0, 1, -2]], source: 0 }],
    ["bellman-ford", { vertices: 2, edges: [[0, 2, 1]], source: 0 }],
    ["kth-smallest-bst", { tree: [5, 8, 2], k: 1 }],
    ["regular-expression-matching", { a: "b", b: "**b" }],
    ["word-break", JSON.parse('{"text":"hello","words":["hello"],"__proto__":{}}')],
  ];
  for (const [id, input] of tests) {
    const algorithm = getAlgorithm(id)!;
    assert.equal(algorithm.validateInput(input).valid, false, id);
    assert.throws(() => algorithm.execute(input));
  }
  assert.throws(() => getAlgorithm("house-robber")!.parseInput(" ".repeat(16001)), /16,000/);
  assert.equal(execute("cherry-pickup-ii", Array.from({ length: 8 }, () => Array(8).fill(1))), 16);
  assert.equal(execute("coin-change-minimum-coins", { coins: [3], amount: 5 }), -1);
  assert.equal(execute("maximum-subarray", [-9, -6, -2, -5]), -2);
  assert.equal(execute("maximum-path-sum", [-2, -3, -1]), -1);
  assert.equal(execute("minimum-depth", [1, 2, null, 3]), 3);
});

test("editing JSON clears a playing trace and its old timeline", () => {
  const store = useExecutionStore.getState();
  store.loadAlgorithm(getAlgorithm("house-robber")!);
  store.runAlgorithm();
  store.play();
  assert.equal(useExecutionStore.getState().isPlaying, true);
  store.setRawInput("[3,1,3]");
  assert.equal(useExecutionStore.getState().isPlaying, false);
  assert.equal(useExecutionStore.getState().steps.length, 0);
  store.runAlgorithm();
  assert.equal(useExecutionStore.getState().steps.slice(-1)[0].returnValue, 6);
  store.reset();
});

test("added sorts preserve duplicates and agree with an independent numeric sort", () => {
  const sorts = ["selection", "quick", "heap", "counting", "radix", "bucket", "shell"];
  for (let round = 0; round < 25; round++) {
    const values = Array.from({ length: round === 24 ? 28 : round }, () => random(21) - 10);
    for (const sort of sorts) {
      const input = values.map((value) => sort === "bucket" ? (value + 10) / 20 : sort === "radix" ? (value + 10) * 47 : value);
      assert.deepEqual(execute(`${sort}-sort`, input), [...input].sort((a, b) => a - b), sort);
    }
  }
});

test("window, stack, range queries and heap invariants agree with elementary references", () => {
  for (let round = 0; round < 25; round++) {
    const values = Array.from({ length: 1 + random(23) }, () => random(21) - 10);
    const left = random(values.length);
    const right = left + random(values.length - left);
    const interval = values.slice(left, right + 1);
    const sum = interval.reduce((a, b) => a + b, 0);
    const k = 1 + random(values.length);
    assert.deepEqual(execute("sliding-window-maximum", { values, k }),
      Array.from({ length: values.length - k + 1 }, (_, i) => Math.max(...values.slice(i, i + k))));
    assert.deepEqual(execute("next-greater-element", values),
      values.map((value, index) => values.slice(index + 1).find((candidate) => candidate > value) ?? null));
    assert.deepEqual(execute("prefix-sum-queries", { values, queries: [[left, right]] }), [sum]);
    assert.deepEqual(execute("sparse-table", { values, queries: [[left, right]] }), [Math.min(...interval)]);
    assert.equal(execute("segment-tree-range-query", { values, left, right }), sum);
    assert.equal(execute("fenwick-tree", { values, index: right }), values.slice(0, right + 1).reduce((a, b) => a + b, 0));
    function assertHeap(heap: number[], expected: number[]) {
      assert.ok(heap.every((value, index) => !index || value >= heap[Math.floor((index - 1) / 2)]));
      assert.deepEqual([...heap].sort((a, b) => a - b), [...expected].sort((a, b) => a - b));
    }
    const heap = execute("heapify", values) as number[];
    assertHeap(heap, values);
    assertHeap(execute("heap-insertion", { heap, value: -10 }) as number[], [...values, -10]);
    const extracted = execute("heap-deletion", heap) as { minimum: number; heap: number[] };
    const sorted = [...values].sort((a, b) => a - b);
    assert.equal(extracted.minimum, sorted[0]);
    assertHeap(extracted.heap, sorted.slice(1));
  }
});

test("Unicode matching and palindrome algorithms agree with brute-force search", () => {
  const alphabet = ["a", "b", "🦉", "é"];
  for (let round = 0; round < 30; round++) {
    const source = Array.from({ length: random(20) }, () => alphabet[random(alphabet.length)]);
    const term = Array.from({ length: 1 + random(5) }, () => alphabet[random(alphabet.length)]);
    const matches = source.flatMap((_, i) => term.every((character, j) => character === source[i + j]) ? [i] : []);
    for (const id of ["kmp", "rabin-karp", "z-algorithm", "boyer-moore"]) {
      assert.deepEqual(execute(id, { text: source.join(""), pattern: term.join("") }), matches, id);
    }
    let longest: string[] = [];
    for (let start = 0; start < source.length; start++) {
      for (let end = start + 1; end <= source.length; end++) {
        const candidate = source.slice(start, end);
        if (candidate.length > longest.length && candidate.every((character, i) => character === candidate[candidate.length - 1 - i])) longest = candidate;
      }
    }
    assert.equal(execute("manacher", source.join("")), longest.join(""));
    assert.equal(Array.from(String(execute("longest-palindromic-substring", source.slice(0, 16).join("")))).length,
      Array.from(String(execute("manacher", source.slice(0, 16).join("")))).length);
  }
});

test("backtracking covers combinatorial limits and backtracks without inventing solutions", () => {
  assert.equal((execute("subsets", [1, 2, 3, 4, 5, 6, 7, 8]) as unknown[]).length, 256);
  assert.equal((execute("permutations", [1, 2, 3, 4, 5]) as unknown[]).length, 120);
  const queens = execute("n-queens", 6) as number[][];
  assert.equal(queens.length, 4);
  for (const columns of queens) {
    assert.equal(new Set(columns).size, 6);
    assert.equal(new Set(columns.map((column, row) => column + row)).size, 6);
    assert.equal(new Set(columns.map((column, row) => column - row)).size, 6);
  }
  assert.equal((execute("generate-parentheses", 6) as string[]).length, 132);
  assert.equal((execute("tower-of-hanoi", 8) as unknown[]).length, 255);
  assert.equal(execute("word-search", { board: ["AAAA", "AAAA", "AABA", "AAAA"], word: "BBBBB" }), false);
  assert.deepEqual(execute("combination-sum", { values: [1, 2, 3, 4, 5, 6, 7, 8], target: 0 }), [[]]);
  assert.deepEqual(execute("trie-deletion", { words: ["a", "app", "apple", "apt"], word: "app" }), ["a", "apple", "apt"]);
  assert.equal(execute("fast-exponentiation", { base: -10, exponent: 15 }), -(10 ** 15));
});

test("advanced DP matches digit enumeration, minimax egg dropping, and exhaustive directed tours", () => {
  for (let round = 0; round < 22; round++) {
    const limit = random(500);
    const sum = random(28);
    const matching = Array.from({ length: limit + 1 }, (_, value) => value)
      .filter((value) => Array.from(String(value), Number).reduce((total, digit) => total + digit, 0) === sum).length;
    assert.equal(execute("digit-dp", { limit, sum }), matching);
    const eggs = 1 + random(5);
    const floors = random(16);
    const minimax = Array.from({ length: eggs + 1 }, () => Array<number>(floors + 1).fill(0));
    for (let floor = 1; floor <= floors; floor++) minimax[1][floor] = floor;
    for (let available = 2; available <= eggs; available++) {
      for (let floor = 1; floor <= floors; floor++) {
        minimax[available][floor] = Math.min(...Array.from({ length: floor }, (_, below) =>
          1 + Math.max(minimax[available - 1][below], minimax[available][floor - below - 1])));
      }
    }
    assert.equal(execute("egg-dropping", { eggs, floors }), minimax[eggs][floors]);
    const vertices = 2 + random(5);
    const cost = Array.from({ length: vertices }, (_, i) => Array.from({ length: vertices }, (_, j) => i === j ? 0 : random(20)));
    function oracle(path: number[], remaining: number[]): number {
      const last = path[path.length - 1];
      if (remaining.length === 0) return cost[last][0];
      return Math.min(...remaining.map((next) => cost[last][next] +
        oracle([...path, next], remaining.filter((candidate) => candidate !== next))));
    }
    const result = execute("traveling-salesman-bitmask", cost) as { cost: number; route: number[] };
    assert.equal(result.cost, oracle([0], cost.slice(1).map((_, index) => index + 1)));
    assert.equal(result.route[0], 0);
    assert.equal(result.route[vertices], 0);
    assert.equal(new Set(result.route.slice(0, -1)).size, vertices);
    assert.equal(result.route.slice(1).reduce((total, vertex, index) => total + cost[result.route[index]][vertex], 0), result.cost);
  }
  assert.equal(execute("frog-jump", [0, 1, 2, 3, 4, 8, 9, 11]), false);
  assert.equal(execute("cherry-pickup", [[1, -1], [-1, 1]]), 0);
  assert.equal(execute("cherry-pickup", Array.from({ length: 6 }, () => Array(6).fill(1))), 20);
  assert.equal(execute("palindrome-partitioning-ii", "a".repeat(28)), 0);
  assert.equal(execute("boolean-parenthesization", Array(12).fill("T").join("|")), 58786);
  assert.equal(execute("digit-dp", { limit: 999999, sum: 54 }), 1);
});

test("stock variants agree with exhaustive legal buy, sell and rest schedules", () => {
  for (let round = 0; round < 28; round++) {
    const prices = Array.from({ length: random(8) }, () => random(12));
    const fee = random(5);
    function optimum(maxSales: number, feePerSale: number, restDays: number) {
      function search(day: number, held: boolean, sales: number, lastSale: number): number {
        if (day >= prices.length) return held ? -Infinity : 0;
        let best = search(day + 1, held, sales, lastSale);
        if (held && sales < maxSales) {
          best = Math.max(best, prices[day] - feePerSale + search(day + 1, false, sales + 1, day));
        } else if (!held && sales < maxSales && day - lastSale > restDays) {
          best = Math.max(best, -prices[day] + search(day + 1, true, sales, lastSale));
        }
        return best;
      }
      return search(0, false, 0, -2);
    }
    assert.equal(execute("stock-single-transaction", prices), optimum(1, 0, 0));
    assert.equal(execute("stock-two-transactions", prices), optimum(2, 0, 0));
    assert.equal(execute("stock-unlimited-transactions", prices), optimum(Infinity, 0, 0));
    assert.equal(execute("stock-transaction-fee", { prices, fee }), optimum(Infinity, fee, 0));
    assert.equal(execute("stock-cooldown", prices), optimum(Infinity, 0, 1));
  }
});

test("Tarjan groups match mutual reachability and Edmonds–Karp matches exhaustive cuts", () => {
  for (let round = 0; round < 30; round++) {
    const vertices = 2 + random(5);
    const labels = Array.from({ length: vertices }, (_, index) => index);
    const edges = Array.from({ length: 12 }, () => [random(vertices), random(vertices), random(5)]);
    const reach = labels.map((from) => labels.map((to) => from === to || edges.some(([a, b]) => a === from && b === to)));
    for (const via of labels) {
      for (const from of labels) {
        for (const to of labels) reach[from][to] ||= reach[from][via] && reach[via][to];
      }
    }
    const groups: number[][] = [];
    for (const from of labels) {
      if (groups.some((group) => group.includes(from))) continue;
      groups.push(labels.filter((to) => reach[from][to] && reach[to][from]));
    }
    const unweighted = { vertices, edges: edges.map(([from, to]) => [from, to]) };
    assert.deepEqual(execute("tarjan-scc", unweighted), groups);
    const source = 0;
    const sink = vertices - 1;
    function cut(mask: number) {
      return edges.reduce((total, [from, to, capacity]) =>
        total + ((mask & (1 << from)) && !(mask & (1 << to)) ? capacity : 0), 0);
    }
    const cutWeights = Array.from({ length: 1 << vertices }, (_, mask) => mask)
      .filter((mask) => (mask & 1) && !(mask & (1 << sink))).map(cut);
    const result = execute("edmonds-karp", { vertices, edges, source, sink }) as { flow: number; sourceSide: number[] };
    assert.equal(result.flow, Math.min(...cutWeights));
    assert.ok(result.sourceSide.includes(source) && !result.sourceSide.includes(sink));
    assert.equal(cut(result.sourceSide.reduce((mask, vertex) => mask | (1 << vertex), 0)), result.flow);
  }
});

test("grid graph lessons honor movement, timing and empty-frontier boundaries", () => {
  assert.deepEqual(execute("flood-fill", { grid: [[1, 0], [0, 1]], row: 0, column: 0, color: 2 }), [[2, 0], [0, 1]]);
  assert.equal(execute("number-of-islands", [[1, 0], [0, 1]]), 2);
  assert.equal(execute("rotting-oranges", [[0]]), 0);
  assert.equal(execute("rotting-oranges", [[1, 0, 2]]), -1);
  assert.equal(execute("rotting-oranges", [[2, 1, 1, 1, 2]]), 2);
  assert.equal(execute("shortest-path-binary-matrix", [[0]]), 1);
  assert.equal(execute("shortest-path-binary-matrix", [[1]]), -1);
  assert.equal(execute("number-of-provinces", [[0]]), 1);
  assert.equal(getAlgorithm("number-of-provinces")!.validateInput([[0, 1], [0, 0]]).valid, false);
});

test("AVL edits preserve sorted keys and bound the height difference at every node", () => {
  function inspect(node: TreeNode | null, keys: number[]): number {
    if (!node) return 0;
    const left = inspect(node.left, keys);
    keys.push(node.value!);
    const right = inspect(node.right, keys);
    assert.ok(Math.abs(left - right) <= 1, `Unbalanced node ${node.value}`);
    return 1 + Math.max(left, right);
  }
  for (let round = 0; round < 48; round++) {
    const values = Array.from({ length: round % 31 }, () => random(41) - 20);
    const value = random(41) - 20;
    for (const [operation, expected] of [
      ["avl-insertion", new Set([...values, value])],
      ["avl-deletion", new Set(values.filter((key) => key !== value))],
    ] as const) {
      const tree = execute(operation, { values, value });
      const actual: number[] = [];
      inspect(parseTreeInput(JSON.stringify(tree)), actual);
      assert.deepEqual(actual, [...expected].sort((a, b) => a - b));
    }
  }
  assert.equal(getAlgorithm("left-rotation")!.validateInput([4, 2]).valid, false);
  assert.equal(getAlgorithm("right-left-rotation")!.validateInput([4, 2, 6]).valid, false);
});

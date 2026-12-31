import assert from "node:assert/strict";
import { test } from "node:test";
import { getAlgorithm, getAllAlgorithms } from "../src/algorithms/registry";
import { useExecutionStore } from "../src/engine/useExecutionController";
import { runCustomAlgorithmAsync } from "../src/engine/customCodeRunner";
import type { ExecutionStep } from "../src/engine/executionTypes";

function completedValue(step: ExecutionStep): unknown {
  return step.returnValue ?? ("value" in step.event ? step.event.value : undefined);
}

function arrayValues(step: ExecutionStep): unknown[] {
  assert.equal(step.visualizationState.type, "array");
  return step.visualizationState.elements.map((element) => element.value);
}

const expectedDefaults: Record<string, unknown> = {
  "linear-search": 4,
  "binary-search": 6,
  "two-sum-ii": [2, 5],
  "reverse-string": ["o", "l", "l", "e", "h"],
  "move-zeroes": [1, 3, 12, 0, 0],
  "remove-duplicates": [0, 1, 2, 3, 4],
  "squares-of-sorted-array": [0, 1, 9, 16, 100],
  "container-with-most-water": 49,
  "valid-palindrome": true,
  "bubble-sort": [11, 12, 22, 25, 34, 64, 90],
  "insertion-sort": [5, 6, 11, 12, 13],
  "merge-sort": [3, 9, 10, 27, 38, 43, 82],
  "tree-height": 3,
  "tree-traversal": [4, 2, 5, 1, 3],
  "level-order": [[1], [2, 3], [4, 5, 6]],
  "invert-tree": [7, 2],
  "bst-search": 3,
  fibonacci: 8,
  factorial: 120,
  "bfs-graph": true,
  "reverse-linked-list": [5, 4, 3, 2, 1],
  "detect-cycle": true,
  "climbing-stairs": 8,
};

function resultFor(id: string, step: ExecutionStep): unknown {
  const visual = step.visualizationState;
  switch (id) {
    case "reverse-string":
    case "move-zeroes":
      return arrayValues(step);
    case "remove-duplicates":
      return arrayValues(step).slice(0, Number(completedValue(step)));
    case "invert-tree":
      assert.equal(visual.type, "tree");
      return ["L", "R"].map((label) => {
        const child = visual.edges.find((edge) => edge.source === "node-0" && edge.label === label);
        return visual.nodes.find((node) => node.id === child?.target)?.value;
      });
    case "reverse-linked-list": {
      assert.equal(visual.type, "linked-list");
      const result: unknown[] = [];
      let node = visual.nodes.find((item) => item.isHead);
      while (node && result.length < visual.nodes.length) {
        result.push(node.value);
        const nextId = node.nextId;
        node = visual.nodes.find((item) => item.id === nextId);
      }
      assert.equal(node, undefined, "Reversed list must terminate");
      return result;
    }
    default:
      return completedValue(step);
  }
}

const algorithms = getAllAlgorithms().filter((algorithm) => !algorithm.lesson);
assert.deepEqual(algorithms.map(({ id }) => id).sort(), Object.keys(expectedDefaults).sort());

for (const algorithm of algorithms) {
  test(`${algorithm.id} default matches its reference result and emits ordered steps`, () => {
    const input = algorithm.parseInput(algorithm.defaultInput);
    assert.equal(algorithm.validateInput(input).valid, true);
    const before = structuredClone(input);
    const steps = algorithm.execute(input);
    const final = steps.at(-1);
    assert.ok(final);
    assert.deepEqual(resultFor(algorithm.id, final), expectedDefaults[algorithm.id]);
    assert.deepEqual(input, before, "A run must preserve its parsed input");
    for (const [index, step] of steps.entries()) {
      assert.ok(Number.isInteger(step.line) && step.line > 0);
      assert.ok(step.event.type);
      if (index > 0) assert.ok(step.id > steps[index - 1].id);
    }
  });
}

function run(id: string, raw: unknown): ExecutionStep {
  const algorithm = getAlgorithm(id);
  assert.ok(algorithm);
  const input = algorithm.parseInput(raw);
  assert.equal(algorithm.validateInput(input).valid, true);
  const final = algorithm.execute(input).at(-1);
  assert.ok(final);
  return final;
}

test("seeded sorting and searching agree with built-in references", () => {
  let seed = 20261215;
  function draw() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 16) % 21 - 10;
  }
  const fixtures = [[0], [4, 3, 2, 1], [-3, -1, 0, 9],
    ...Array.from({ length: 40 }, (_, index) => Array.from({ length: 1 + index % 12 }, draw))];
  for (const array of fixtures) {
    const expected = [...array].sort((a, b) => a - b);
    for (const id of ["bubble-sort", "insertion-sort", "merge-sort"]) {
      assert.deepEqual(completedValue(run(id, array)), expected);
    }
    for (const target of [draw(), array[0], 100]) {
      assert.equal(completedValue(run("linear-search", { array, target })), array.indexOf(target));
      const index = Number(completedValue(run("binary-search", { array: expected, target })));
      if (expected.includes(target)) assert.equal(expected[index], target);
      else assert.equal(index, -1);
    }
  }
});

test("Grid BFS handles reachable, disconnected and identical endpoints", () => {
  const scenario = { rows: 3, cols: 3, start: [0, 0], end: [0, 2], walls: [[0, 1]] };
  const result = run("bfs-graph", scenario);
  assert.equal(completedValue(result), true);
  assert.equal(result.visualizationState.type, "grid");
  assert.equal(result.visualizationState.grid.flat().filter((cell) => cell.state === "path").length, 3);
  assert.equal(completedValue(run("bfs-graph", { ...scenario, walls: [[0, 1], [1, 0]] })), false);
  assert.equal(completedValue(run("bfs-graph", { ...scenario, end: scenario.start })), true);
  const bfs = getAlgorithm("bfs-graph")!;
  for (const invalid of [null, { ...scenario, end: [-1, 0] }, { ...scenario, rows: 1000 }]) {
    assert.equal(bfs.validateInput(invalid).valid, false);
  }
});

test("malformed integer and tree input is rejected", () => {
  assert.equal(getAlgorithm("constructor"), undefined);
  for (const id of ["fibonacci", "factorial", "climbing-stairs"]) {
    const algorithm = getAlgorithm(id)!;
    for (const input of ["2.5", "2abc", "Infinity"]) {
      assert.equal(algorithm.validateInput(algorithm.parseInput(input)).valid, false);
    }
  }
  const tree = getAlgorithm("invert-tree")!;
  assert.throws(() => tree.parseInput("[null,1]"), /without a parent/);
  assert.throws(() => tree.parseInput("[9007199254740993]"), /safe integers/);
  const empty = run("invert-tree", "[]");
  assert.equal(empty.event.type, "RETURN");
});

test("ordered algorithms reject invalid order, non-finite values and oversized inputs", () => {
  const binarySearch = getAlgorithm("binary-search")!;
  assert.equal(binarySearch.validateInput({ array: [3, 1], target: 1 }).valid, false);
  assert.equal(binarySearch.validateInput({ array: [1, 2], target: Infinity }).valid, false);
  assert.equal(binarySearch.validateInput({ array: Array(101).fill(1), target: 1 }).valid, false);
  const squares = getAlgorithm("squares-of-sorted-array")!;
  assert.equal(squares.validateInput([1, 1e9]).valid, false);
  assert.deepEqual(completedValue(run("squares-of-sorted-array", [-7, -3, 0, 3, 9])), [0, 9, 9, 49, 81]);
});

test("cycle detection handles linear lists, self-loops and collisions after 15 steps", () => {
  assert.equal(completedValue(run("detect-cycle", { values: [], cyclePos: null })), false);
  assert.equal(completedValue(run("detect-cycle", { values: [1, 2, 3], cyclePos: null })), false);
  assert.equal(completedValue(run("detect-cycle", { values: [1], cyclePos: 0 })), true);
  const values = Array.from({ length: 30 }, (_, index) => index);
  assert.equal(completedValue(run("detect-cycle", { values, cyclePos: 25 })), true);
  assert.equal(getAlgorithm("detect-cycle")!.validateInput({ values, cyclePos: 30 }).valid, false);
});

test("stopping at a playback boundary clears the playing state", () => {
  const store = useExecutionStore.getState();
  store.loadAlgorithm(getAlgorithm("binary-search")!);
  store.runAlgorithm();
  store.play();
  assert.equal(useExecutionStore.getState().isPlaying, true);
  store.prev();
  assert.equal(useExecutionStore.getState().isPlaying, false);
  store.play();
  store.setRawInput("invalid");
  store.runAlgorithm();
  assert.equal(useExecutionStore.getState().isPlaying, false);
  store.reset();
});

test("a cancelled Playground request returns without executing source", async () => {
  const result = await runCustomAlgorithmAsync("return 42", [], { signal: AbortSignal.abort() });
  assert.equal(result.success, false);
  assert.equal(result.returnValue, undefined);
  assert.match(result.error ?? "", /cancelled/);
});

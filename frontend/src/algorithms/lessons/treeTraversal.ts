import { frame } from "@/engine/stepBuilder";
import type { CallFrame } from "@/engine/executionTypes";
import { lesson } from "./lesson";
import { readTree, treeState, type TreeNode } from "./treeInput";

function breadth(id: string, mode: "min" | "zigzag" | "right", output: unknown) {
  return lesson({
    id, output, example: [3, 9, 20, null, null, 15, 7], visualizationType: "tree",
    constraints: "Level-order tree with up to 63 entries. Use null for missing children.",
    application: mode === "min" ? "Find the closest terminal branch." : "Summarize nodes by their depth.",
    pitfall: mode === "min" ? "A node with exactly one child is not a leaf." : "Group a full level before choosing the output order.",
    pseudocode: ["Enqueue the root and group nodes by level.", mode === "min" ? "Stop at the first leaf."
      : mode === "right" ? "Select the rightmost node from each completed level." : "Alternate the order of complete levels."],
    read: readTree, preview: treeState,
    run(root, show) {
      if (!root) return mode === "min" ? 0 : [];
      const queue = [root], seen = new Map<string, unknown>(), levels: number[][] = [], rightSide: number[] = [];
      let head = 0, depth = 0;
      while (head < queue.length) {
        const end = queue.length, level: number[] = [];
        depth++;
        while (head < end) {
          const node = queue[head++];
          seen.set(node.id, depth);
          level.push(node.value!);
          show(1, treeState(root, node.id, seen), "Process the current queue entry at its level.", { depth, queued: queue.slice(head).map((entry) => entry.value) });
          if (mode === "min" && !node.left && !node.right) {
            show(2, treeState(root, node.id, seen), "The first leaf reached has minimum depth.", { depth });
            return depth;
          }
          if (node.left) queue.push(node.left);
          if (node.right) queue.push(node.right);
        }
        if (mode === "right") rightSide.push(level[level.length - 1]);
        if (mode === "zigzag") levels.push(depth % 2 ? level : level.reverse());
        if (mode !== "min") show(2, treeState(root, queue[end - 1].id, seen),
          mode === "right" ? "Choose the last node at this depth." : "Commit this level in the indicated direction.", { depth, level, rightSide });
      }
      return mode === "zigzag" ? levels : rightSide;
    },
  });
}

function treeDp(id: string, mode: "diameter" | "balance" | "sum", example: number[] | (number | null)[], output: unknown) {
  return lesson({
    id, example, output, visualizationType: "tree", read: readTree, preview: treeState,
    constraints: "Level-order tree with up to 63 entries. Node values are integers from −1000 to 1000.",
    application: mode === "balance" ? "Assess balance in a hierarchical index." : "Combine branch summaries to identify an optimal path.",
    pitfall: mode === "sum" ? "Only one downward branch can be reported to a parent. The global path may use both."
      : "The summary returned to a parent differs from the property measured over the entire tree.",
    pseudocode: ["Visit each node and recursively summarize its children.",
      mode === "sum" ? "Combine positive gains from both children and return the best single downward gain."
        : "Combine child heights, update the global property, and return the node height."],
    run(root, show) {
      let high = mode === "sum" ? -Infinity : 0, balanced = true;
      const visited = new Map<string, number>(), stack: CallFrame[] = [];
      function visit(node: TreeNode | null): number {
        if (!node) return 0;
        stack.push(frame(node.id, id, { node: node.value }, {}, 1));
        show(1, treeState(root, node.id, visited), "Both child summaries must be computed before this node.", { node: node.value }, stack);
        const left = visit(node.left), right = visit(node.right);
        let result: number;
        if (mode === "sum") {
          high = Math.max(high, node.value! + Math.max(0, left) + Math.max(0, right));
          result = node.value! + Math.max(0, left, right);
        } else {
          high = Math.max(high, left + right);
          balanced &&= Math.abs(left - right) <= 1;
          result = 1 + Math.max(left, right);
        }
        visited.set(node.id, result);
        show(2, treeState(root, node.id, visited), "The highlighted node combines its completed child summaries.",
          { left, right, result, best: high, balanced }, stack);
        stack.pop();
        return result;
      }
      visit(root);
      return !root && mode === "sum" ? null : mode === "balance" ? balanced : high;
    },
  });
}

export const treeTraversalLessons = [
  breadth("minimum-depth", "min", 2),
  breadth("zigzag-traversal", "zigzag", [[3], [20, 9], [15, 7]]),
  breadth("right-side-view", "right", [3, 20, 7]),
  treeDp("diameter-binary-tree", "diameter", [1, 2, 3, 4, 5], 3),
  treeDp("balanced-binary-tree", "balance", [1, 2, 2, 3, 3, null, null, 4, 4], false),
  treeDp("maximum-path-sum", "sum", [-10, 9, 20, null, null, 15, 7], 42),
  lesson({
    id: "symmetric-tree", example: [1, 2, 2, 3, 4, 4, 3], output: true,
    constraints: "Level-order tree with up to 63 entries. Use null for missing children.",
    application: "Verify mirrored structure in a hierarchy.", pitfall: "Compare outside pairs with outside pairs and inside pairs with inside pairs.",
    pseudocode: ["Compare a mirrored pair of nodes.", "Enqueue the corresponding outside and inside pairs."],
    read: readTree, preview: treeState, visualizationType: "tree",
    run(root, show) {
      if (!root) return true;
      const queue: [TreeNode | null, TreeNode | null][] = [[root.left, root.right]];
      const matched = new Map<string, unknown>();
      for (let i = 0; i < queue.length; i++) {
        const [left, right] = queue[i];
        if (!left && !right) continue;
        const equal = Boolean(left && right && left.value === right.value);
        if (equal) { matched.set(left!.id, "match"); matched.set(right!.id, "match"); }
        show(1, treeState(root, left?.id ?? right?.id, matched), equal ? "The mirrored values match." : "The mirrored shapes or values differ.",
          { left: left?.value ?? null, right: right?.value ?? null });
        if (!equal) return false;
        queue.push([left!.left, right!.right], [left!.right, right!.left]);
        show(2, treeState(root, left!.id, matched), "Pair outside children and inside children before moving deeper.");
      }
      return true;
    },
  }),
];

import { flattenTree, parseTreeInput, type TreeNode } from "@/utils/treeParser";
import type { TreeEdgeState, VisualizationState } from "@/engine/executionTypes";
import { integer, requireInput } from "./inputs";

export function readTree(raw: unknown): TreeNode | null {
  requireInput(Array.isArray(raw) && raw.length <= 63, "Enter a level-order array of at most 63 values and nulls.");
  return parseTreeInput(JSON.stringify(raw.map((value) => value === null ? null : integer(value, -1000, 1000, "Node value"))));
}

export function treeState(root: TreeNode | null, active?: string, visited?: ReadonlyMap<string, unknown>): VisualizationState {
  const flat = flattenTree(root);
  const edges = flat.flatMap((node): TreeEdgeState[] => node.parentId === null ? [] : [{
    id: node.id, source: node.parentId, target: node.id, label: node.side === "left" ? "L" : "R",
    state: node.id === active ? "active" : visited?.has(node.id) ? "traversed" : "default",
  }]);
  return {
    type: "tree", currentNodeId: active, edges,
    nodes: flat.map((node) => ({
      id: node.id, value: node.value, depth: node.depth, position: node.position,
      state: node.id === active ? "current" : visited?.has(node.id) ? "visited" : "default",
      returnValue: visited?.get(node.id),
    })),
  };
}

export function validBst(root: TreeNode | null, check?: (node: TreeNode, valid: boolean, min: number, max: number) => void): boolean {
  function visit(node: TreeNode | null, min: number, max: number): boolean {
    if (!node) return true;
    const within = node.value! > min && node.value! < max;
    check?.(node, within, min, max);
    return within && visit(node.left, min, node.value!) && visit(node.right, node.value!, max);
  }
  return visit(root, -Infinity, Infinity);
}

export function serializeLevelOrder(root: TreeNode | null): (number | null)[] {
  if (!root) return [];
  const queue: (TreeNode | null)[] = [root], values: (number | null)[] = [];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    values.push(node?.value ?? null);
    if (node) queue.push(node.left, node.right);
  }
  while (values[values.length - 1] === null) values.pop();
  return values;
}

export type { TreeNode };

import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson } from "./lesson";
import { readTree, serializeLevelOrder, treeState, validBst, type TreeNode } from "./treeInput";

interface AvlNode extends TreeNode {
  value: number;
  left: AvlNode | null;
  right: AvlNode | null;
  height: number;
}
type Attach = (node: AvlNode | null) => void;
type Direction = "left" | "right";
const height = (node: AvlNode | null) => node?.height ?? 0;
const balance = (node: AvlNode) => height(node.left) - height(node.right);
function update(node: AvlNode) {
  node.height = 1 + Math.max(height(node.left), height(node.right));
  return node;
}
function rotate(node: AvlNode, direction: Direction) {
  const outer = direction === "left" ? "right" : "left";
  const pivot = node[outer]!;
  node[outer] = pivot[direction];
  pivot[direction] = update(node);
  return update(pivot);
}

function shape(node: TreeNode | null): AvlNode | null {
  if (!node) return null;
  return update({ id: node.id, value: node.value!, left: shape(node.left), right: shape(node.right), height: 1 });
}

const rotations = {
  "left-rotation": { direction: "left", double: false, example: [10, 5, 20, null, null, 15, 25], output: [20, 10, 25, 5, 15] },
  "right-rotation": { direction: "right", double: false, example: [20, 10, 25, 5, 15], output: [10, 5, 20, null, null, 15, 25] },
  "left-right-rotation": { direction: "right", double: true, example: [30, 10, 40, null, 20], output: [20, 10, 30, null, null, null, 40] },
  "right-left-rotation": { direction: "left", double: true, example: [10, 0, 30, null, null, 20], output: [20, 10, 30, 0] },
} as const;

function rotation(id: keyof typeof rotations) {
  const operation = rotations[id];
  const direction = operation.direction;
  const outer = direction === "left" ? "right" : "left";
  return lesson({
    id, example: operation.example, output: operation.output,
    constraints: "A level-order BST of up to 63 entries, with every child needed for the chosen rotation present.",
    application: "Transform the shape of a search subtree while preserving its sorted traversal.",
    pitfall: "Reconnect the middle subtree before promoting the pivot.",
    pseudocode: ["Identify the current root and its rotation pivot.", "Rotate the inner child when needed.", "Promote the outer pivot and reconnect the middle subtree."],
    read(raw) {
      const root = shape(readTree(raw));
      requireInput(root && validBst(root) && root[outer] && (!operation.double || root[outer][direction]),
        "Enter a valid BST with the required rotation pivot and child.");
      return root;
    },
    preview: treeState, visualizationType: "tree",
    run(root, show) {
      show(1, treeState(root, root[outer]!.id), "The highlighted child will provide the outer pivot.", { height: root.height, balance: balance(root) });
      if (operation.double) {
        root[outer] = rotate(root[outer]!, outer);
        update(root);
        show(2, treeState(root, root[outer]!.id), "Rotate the inner child to prepare the final rotation.", { height: root.height, balance: balance(root) });
      }
      const result = rotate(root, direction);
      show(3, treeState(result, result.id), "Promote the pivot and reconnect the middle subtree.", { height: result.height, balance: balance(result) });
      return serializeLevelOrder(result);
    },
  });
}

function avlOperation(remove: boolean) {
  return lesson({
    id: remove ? "avl-deletion" : "avl-insertion",
    example: remove ? { values: [20, 10, 30, 25, 40], value: 20 } : { values: [30, 20], value: 10 },
    output: remove ? [25, 10, 30, null, null, null, 40] : [20, 10, 30],
    constraints: "Up to 30 integer keys from −100 to 100. Existing duplicate keys are ignored. The output is level order.",
    application: "Maintain an ordered index with logarithmic tree height after edits.",
    pitfall: "After a deletion, check every ancestor. More than one rebalance can be necessary.",
    pseudocode: ["Build the starting AVL tree and descend to the requested key.", "Make the local BST edit and recompute ancestor heights.", "Rotate unbalanced subtrees and reconnect their roots."],
    read(raw) {
      const input = fields(raw, ["values", "value"]);
      return { values: numbers(input.values, 30), value: integer(input.value, -100, 100, "Key") };
    },
    visualizationType: "tree",
    run({ values, value }, show) {
      let root: AvlNode | null = null;
      let id = 0;
      let tracing = false;
      const setRoot: Attach = (node) => { root = node; };
      function report(line: number, node: AvlNode | null, explanation: string) {
        if (tracing) show(line, treeState(root, node?.id), explanation,
          { key: node?.value, height: height(node), balance: node ? balance(node) : 0 });
      }
      function rebalance(node: AvlNode, attach: Attach) {
        update(node);
        report(2, node, "Compute the ancestor's height and the difference between its child heights.");
        const difference = balance(node);
        if (Math.abs(difference) <= 1) return;
        const heavy = difference > 0 ? "left" : "right";
        const opposite = heavy === "left" ? "right" : "left";
        const child = node[heavy]!;
        if ((difference > 0 && balance(child) < 0) || (difference < 0 && balance(child) > 0)) {
          node[heavy] = rotate(child, heavy);
          report(3, node[heavy], "Rotate the heavy child to align its outer branch.");
        }
        const pivot = rotate(node, opposite);
        attach(pivot);
        report(3, pivot, "Rotate this ancestor to restore the AVL height bound.");
      }
      function insert(node: AvlNode | null, key: number, attach: Attach) {
        if (!node) {
          const leaf = { id: `avl-${id++}`, value: key, left: null, right: null, height: 1 };
          attach(leaf);
          report(2, leaf, "Attach the new key as a leaf.");
          return;
        }
        report(1, node, "Compare the requested key with the current subtree root.");
        if (key === node.value) return;
        const direction = key < node.value ? "left" : "right";
        insert(node[direction], key, (child) => { node[direction] = child; });
        rebalance(node, attach);
      }
      function erase(node: AvlNode | null, key: number, attach: Attach) {
        if (!node) return;
        report(1, node, "Compare the requested key with the current subtree root.");
        if (key === node.value) {
          if (!node.left || !node.right) {
            attach(node.left ?? node.right);
            report(2, node.left ?? node.right, "Replace this node with its only child, or remove the leaf.");
            return;
          }
          let successor = node.right;
          while (successor.left) successor = successor.left;
          const replacement = successor.value;
          erase(node.right, replacement, (child) => { node.right = child; });
          node.value = replacement;
        } else {
          const direction = key < node.value ? "left" : "right";
          erase(node[direction], key, (child) => { node[direction] = child; });
        }
        rebalance(node, attach);
      }
      values.forEach((key) => insert(root, key, setRoot));
      tracing = true;
      report(1, root, "Start the requested edit from the root of the existing AVL tree.");
      if (remove) erase(root, value, setRoot);
      else insert(root, value, setRoot);
      return serializeLevelOrder(root);
    },
  });
}

export const avlLessons = [
  rotation("left-rotation"), rotation("right-rotation"), rotation("left-right-rotation"), rotation("right-left-rotation"),
  avlOperation(false), avlOperation(true),
];

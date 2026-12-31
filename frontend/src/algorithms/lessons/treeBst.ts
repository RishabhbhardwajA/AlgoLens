import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson } from "./lesson";
import { readTree, serializeLevelOrder, treeState, validBst, type TreeNode } from "./treeInput";

function checkedTree(raw: unknown) {
  const root = readTree(raw);
  requireInput(validBst(root), "Enter a valid BST with distinct node values.");
  return root;
}

function mutation(deleting: boolean) {
  return lesson({
    id: deleting ? "bst-deletion" : "bst-insertion", example: { tree: [5, 3, 7, 2, 4, 6, 8], value: deleting ? 5 : 1 },
    output: deleting ? [6, 3, 7, 2, 4, null, 8] : [5, 3, 7, 2, 4, 6, 8, 1],
    constraints: "A valid BST with up to 63 entries and a value from −1000 to 1000.",
    application: "Update an ordered index while preserving efficient search.",
    pitfall: deleting ? "To delete a node with two children, replace its value with the inorder successor and remove the old successor."
      : "An equal key already exists in a strict BST.",
    pseudocode: ["Compare the requested key and descend into the only possible subtree.",
      deleting ? "Remove a leaf, promote a single child, or replace the key with the right-subtree minimum." : "Attach a leaf where the search reaches an empty link."],
    visualizationType: "tree",
    read(raw) {
      const input = fields(raw, ["tree", "value"]);
      return { root: checkedTree(input.tree), value: integer(input.value, -1000, 1000, "Key") };
    },
    preview: ({ root }) => treeState(root),
    run({ root, value }, show) {
      let changedNode: string | undefined;
      function update(node: TreeNode | null): TreeNode | null {
        if (!node) {
          if (deleting) return null;
          changedNode = "inserted";
          return { id: changedNode, value, left: null, right: null };
        }
        show(1, treeState(root, node.id), "The comparison identifies the only subtree that can contain or accept this key.", { key: value, node: node.value });
        if (value < node.value!) node.left = update(node.left);
        else if (value > node.value!) node.right = update(node.right);
        else if (deleting) {
          changedNode = node.id;
          if (!node.left) return node.right;
          if (!node.right) return node.left;
          const right = node.right;
          let successor = right, parent = node;
          while (successor.left) { parent = successor; successor = successor.left; }
          node.value = successor.value;
          if (parent === node) node.right = successor.right;
          else parent.left = successor.right;
        }
        return node;
      }
      root = update(root);
      show(2, treeState(root, changedNode), changedNode ? "The updated links preserve the BST ordering rule."
        : deleting ? "The key was absent." : "The key already exists.", { key: value });
      return serializeLevelOrder(root);
    },
  });
}

export const bstLessons = [
  mutation(false), mutation(true),
  lesson({
    id: "validate-bst", example: [5, 1, 7, null, null, 4, 8], output: false,
    constraints: "Level-order tree with up to 63 entries and integer values.", application: "Verify the integrity of an ordered tree.",
    pitfall: "Checking only a node's parent misses violations of an earlier ancestor's bounds.",
    pseudocode: ["Check whether the node is strictly inside the inherited interval.",
      "Narrow the upper bound for a left child and the lower bound for a right child."],
    read: readTree, preview: treeState, visualizationType: "tree",
    run(root, show) {
      return validBst(root, (node, valid, min, max) =>
        show(1, treeState(root, node.id), valid ? "The key fits into the full ancestor interval." : "The key violates a strict ancestor bound.",
          { lower: Number.isFinite(min) ? min : "−∞", upper: Number.isFinite(max) ? max : "∞", key: node.value, valid }));
    },
  }),
  lesson({
    id: "kth-smallest-bst", example: { tree: [5, 3, 7, 2, 4, 6, 8], k: 4 }, output: 5,
    constraints: "A distinct-key BST with up to 63 entries. k is a 1-based rank. A missing rank returns null.",
    application: "Find a ranked value in an ordered index.", pitfall: "Rank starts at one. Visit an entire left branch before visiting its parent.",
    pseudocode: ["Push ancestors until reaching an empty left edge.", "Pop the next key in sorted order and continue from its right child."],
    visualizationType: "tree",
    read(raw) {
      const input = fields(raw, ["tree", "k"]);
      return { root: checkedTree(input.tree), k: integer(input.k, 1, 63, "Rank") };
    },
    preview: ({ root }) => treeState(root),
    run({ root, k }, show) {
      let current = root, rank = 0;
      const stack: TreeNode[] = [], visited = new Map<string, number>();
      while (current || stack.length) {
        while (current) {
          stack.push(current);
          show(1, treeState(root, current.id, visited), "Save this ancestor while searching its left subtree.", { stack: stack.map((node) => node.value) });
          current = current.left;
        }
        const node = stack.pop()!;
        visited.set(node.id, ++rank);
        show(2, treeState(root, node.id, visited), "The next inorder key has the next ascending rank.", { rank, k });
        if (rank === k) return node.value;
        current = node.right;
      }
      return null;
    },
  }),
  lesson({
    id: "balanced-bst-construction", example: [1, 2, 3, 4, 5, 6, 7], output: [4, 2, 6, 1, 3, 5, 7],
    constraints: "Up to 40 strictly increasing integers from −1000 to 1000.", application: "Build a balanced search index from sorted keys.",
    pitfall: "Exclude the chosen midpoint from both recursive ranges.",
    pseudocode: ["Choose the midpoint of the current half-open range.", "Attach it and continue with the two disjoint subranges."],
    visualizationType: "tree",
    read(raw) {
      const sorted = numbers(raw, 40, -1000, 1000);
      requireInput(sorted.every((value, i) => !i || sorted[i - 1] < value), "Keys must be strictly increasing.");
      return sorted;
    },
    run(sorted, show) {
      let root: TreeNode | null = null;
      function build(start: number, end: number, attach: (node: TreeNode) => void) {
        if (start >= end) return;
        const middle = start + Math.floor((end - start) / 2);
        const node: TreeNode = { id: String(middle), value: sorted[middle], left: null, right: null };
        attach(node);
        show(1, treeState(root, node.id), "The midpoint leaves nearly equal numbers of keys on both sides.", { start, end, middle });
        build(start, middle, (child) => { node.left = child; });
        build(middle + 1, end, (child) => { node.right = child; });
      }
      build(0, sorted.length, (node) => { root = node; });
      return serializeLevelOrder(root);
    },
  }),
];

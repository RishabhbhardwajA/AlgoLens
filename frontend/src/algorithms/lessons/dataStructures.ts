import { fields, integer, numbers, requireInput, text } from "./inputs";
import { lesson, table } from "./lesson";
import { siftDown } from "./sorting";

type HeapOperation = "heapify" | "heap-insertion" | "heap-deletion";
function heap(id: HeapOperation) {
  return lesson({
    id, example: id === "heapify" ? [5, 3, 8, 1, 4] : id === "heap-insertion" ? { heap: [1, 3, 8, 5, 4], value: 2 } : [1, 3, 8, 5, 4],
    output: id === "heapify" ? [1, 3, 8, 5, 4] : id === "heap-insertion" ? [1, 3, 2, 5, 4, 8] : { minimum: 1, heap: [3, 4, 8, 5] },
    constraints: "Up to 31 integers. The insertion and extraction lessons require a valid min heap. Empty extraction returns a null minimum.",
    application: "Maintain the minimum priority in an array-backed queue.", pitfall: "A heap guarantees parent ordering. Other positions need not be sorted.",
    pseudocode: ["Initialize the input or perform the root or tail edit.", "Swap along the affected path until heap order holds."],
    read(raw) {
      const input = id === "heap-insertion" ? fields(raw, ["heap", "value"]) : null;
      const values = numbers(input ? input.heap : raw, 31);
      if (id !== "heapify") requireInput(values.every((value, i) => i === 0 || value >= values[Math.floor((i - 1) / 2)]), "Enter an array in min-heap order.");
      return { values, inserted: input ? integer(input.value, -100, 100, "Value") : null };
    },
    run({ values, inserted }, show) {
      const draw = (line: number, message: string, index?: number, other?: number) => {
        const rows = Array.from({ length: Math.floor(Math.log2(values.length + 1)) + 1 }, (_, depth) => values.slice(2 ** depth - 1, 2 ** (depth + 1) - 1));
        function coordinate(i: number): [number, number] {
          const row = Math.floor(Math.log2(i + 1));
          return [row, i + 1 - 2 ** row];
        }
        show(line, table("Min heap by level", rows, index === undefined ? undefined : coordinate(index), other === undefined ? undefined : [coordinate(other)]), message, { heap: values });
      };
      const compare = (a: number, b: number) => a < b;
      const swap = (a: number, b: number, message: string) => draw(2, message, a, b);
      if (id === "heapify") {
        draw(1, "Start from the last internal node. Leaf subtrees already satisfy heap order.");
        for (let i = Math.floor(values.length / 2) - 1; i >= 0; i--) siftDown(values, i, values.length, compare, swap);
      } else if (inserted !== null) {
        values.push(inserted);
        let i = values.length - 1;
        draw(1, "Append the value as the last leaf.", i);
        while (i > 0) {
          const parent = Math.floor((i - 1) / 2);
          if (!compare(values[i], values[parent])) break;
          [values[i], values[parent]] = [values[parent], values[i]];
          swap(parent, i, "Exchange the new value with its parent.");
          i = parent;
        }
      } else {
        const minimum = values[0] ?? null;
        const tail = values.pop();
        if (values.length) {
          values[0] = tail!;
          draw(1, "Move the last leaf to the root after removing the minimum.", 0);
          siftDown(values, 0, values.length, compare, swap);
        } else draw(1, "The heap has no other values after extraction.");
        return { minimum, heap: values };
      }
      return values;
    },
  });
}

type SegmentOperation = "segment-tree-construction" | "segment-tree-range-query" | "segment-tree-point-update";
function segment(id: SegmentOperation) {
  const construction = id === "segment-tree-construction";
  const update = id === "segment-tree-point-update";
  return lesson({
    id, example: construction ? [2, 4, 1, 3] : update ? { values: [2, 4, 1, 3], index: 1, value: 7 } : { values: [2, 4, 1, 3], left: 1, right: 3 },
    output: construction ? [10, 6, 4, 2, 4, 1, 3] : update ? [13, 9, 4, 2, 7, 1, 3] : 8,
    constraints: "1–24 integers with zero-based inclusive bounds. Construction and update return the padded binary tree in level order.",
    application: "Store sums that support local edits and range queries.", pitfall: "Pad the extra leaves with zero, the identity for addition.",
    pseudocode: ["Place input values in the leaves of a complete tree.", "Compute parent sums from their two children.", "Decompose the query or update the relevant root-to-leaf path."],
    read(raw) {
      const input = construction ? null : fields(raw, update ? ["values", "index", "value"] : ["values", "left", "right"]);
      const values = numbers(input ? input.values : raw, 24, -100, 100, 1);
      const start = input ? integer(input[update ? "index" : "left"], 0, values.length - 1, "Index") : 0;
      return { values, start, end: input && !update ? integer(input.right, start, values.length - 1, "Right endpoint") : start,
        replacement: input && update ? integer(input.value, -100, 100, "New value") : 0 };
    },
    run({ values, start, end, replacement }, show) {
      const leaf = 2 ** Math.ceil(Math.log2(values.length));
      const data = new Array<number>(2 * leaf).fill(0);
      values.forEach((value, index) => { data[leaf + index] = value; });
      function draw(line: number, message: string, index?: number, result?: number) {
        const rows = Array.from({ length: Math.log2(leaf) + 1 }, (_, depth) => data.slice(2 ** depth, 2 ** (depth + 1)));
        const depth = index === undefined ? 0 : Math.floor(Math.log2(index));
        show(line, table("Range sums by tree level", rows, index === undefined ? undefined : [depth, index - 2 ** depth]), message, { result });
      }
      draw(1, "Place values at consecutive leaves and use zero padding.");
      for (let i = leaf - 1; i > 0; i--) {
        data[i] = data[2 * i] + data[2 * i + 1];
        draw(2, "Store the sum of both child intervals.", i);
      }
      if (construction) return data.slice(1);
      if (update) {
        let i = leaf + start;
        data[i] = replacement;
        draw(3, "Replace the selected leaf.", i);
        for (i = Math.floor(i / 2); i > 0; i = Math.floor(i / 2)) {
          data[i] = data[2 * i] + data[2 * i + 1];
          draw(3, "Recompute an ancestor of the edited leaf.", i);
        }
        return data.slice(1);
      }
      let result = 0;
      let left = leaf + start;
      let right = leaf + end;
      const add = (i: number) => {
        result += data[i];
        draw(3, "Add a covered segment to the running total.", i, result);
      };
      while (left <= right) {
        if (left % 2 === 1) add(left++);
        if (right % 2 === 0) add(right--);
        left = Math.floor(left / 2);
        right = Math.floor(right / 2);
      }
      return result;
    },
  });
}

const fenwick = lesson({
  id: "fenwick-tree", example: { values: [3, 1, 4, 1, 5], index: 3 }, output: 9,
  constraints: "1–32 integers. The prefix ends at the supplied zero-based index.", application: "Query running sums using binary-indexed totals.",
  pitfall: "Internal indices start at one so that each least significant bit defines a nonempty chunk.",
  pseudocode: ["Build chunk totals and forward each total to its parent.", "Sum the chunks ending at the prefix boundary."],
  read(raw) {
    const input = fields(raw, ["values", "index"]);
    const values = numbers(input.values, 32, -100, 100, 1);
    return { values, index: integer(input.index, 0, values.length - 1, "Index") };
  },
  run({ values, index }, show) {
    const chunks = [0, ...values];
    for (let i = 1; i < chunks.length; i++) {
      const parent = i + (i & -i);
      if (parent >= chunks.length) continue;
      chunks[parent] += chunks[i];
      show(1, table("Binary-indexed chunks", [chunks], [0, parent], [[0, i]]), "Forward this completed chunk to its containing chunk.");
    }
    let sum = 0;
    for (let i = index + 1; i > 0; i -= i & -i) {
      sum += chunks[i];
      show(2, table("Binary-indexed chunks", [chunks], [0, i]), "Add this disjoint chunk and clear its least significant bit.", { sum });
    }
    return sum;
  },
});

type TrieOperation = "trie-insertion" | "trie-search" | "trie-prefix-search" | "trie-deletion";
interface TrieNode {
  id: number;
  edge: string;
  word: boolean;
  children: Map<string, TrieNode>;
}

function trie(id: TrieOperation) {
  const insertion = id === "trie-insertion";
  const prefix = id === "trie-prefix-search";
  const deletion = id === "trie-deletion";
  return lesson({
    id, example: { words: ["app", "apple", "bat"], word: insertion ? "apt" : prefix ? "ap" : "app" },
    output: insertion ? ["app", "apple", "apt", "bat"] : deletion ? ["apple", "bat"] : true,
    constraints: "Up to 12 stored words. Words and the requested term have at most 10 Unicode code points. Empty strings are allowed.",
    application: "Use character branches for a bounded dictionary or autocomplete.", pitfall: "Preserve shared branches when adding or removing terminal markers.",
    pseudocode: ["Build the input dictionary from character branches.", "Walk the requested character path.", "Check or update the terminal mark and prune unused branches when removing a word."],
    read(raw) {
      const input = fields(raw, ["words", "word"]);
      requireInput(Array.isArray(input.words) && input.words.length <= 12, "Enter up to 12 stored words.");
      return { words: input.words.map((word) => text(word, 10, "Stored word")), word: text(input.word, 10, "Requested term") };
    },
    run({ words, word }, show) {
      let identity = 0;
      const node = (edge: string): TrieNode => ({ id: identity++, edge, word: false, children: new Map() });
      const root = node("");
      const create = (parent: TrieNode, character: string) => {
        const child = parent.children.get(character) ?? node(character);
        parent.children.set(character, child);
        return child;
      };
      for (const entry of words) {
        let current = root;
        for (const character of entry) current = create(current, character);
        current.word = true;
      }
      const draw = (line: number, selected: TrieNode, message: string) => {
        const rows: Array<Array<string | number>> = [];
        const collect = (current: TrieNode, parent: string | number) => {
          rows.push([current.id, parent, current.edge || "root", current.word ? "word" : ""]);
          current.children.forEach((child) => collect(child, current.id));
        };
        collect(root, "—");
        const row = rows.findIndex((entry) => entry[0] === selected.id);
        show(line, table("Trie branches", rows, row < 0 ? undefined : [row, 2], undefined, { columnLabels: ["Node", "Parent", "Edge", "Terminal"] }), message);
      };
      draw(1, root, "Build the dictionary and mark completed words.");
      let current = root;
      const parents: Array<[TrieNode, string]> = [];
      let found = true;
      for (const character of word) {
        const child = insertion ? create(current, character) : current.children.get(character);
        if (!child) { found = false; draw(2, current, "The requested character has no outgoing branch."); break; }
        parents.push([current, character]);
        current = child;
        draw(2, current, "Follow the matching character branch.");
      }
      if (insertion) current.word = true;
      if (deletion && found && current.word) {
        current.word = false;
        for (let i = parents.length - 1; i >= 0 && !current.word && !current.children.size; i--) {
          const [parent, character] = parents[i];
          parent.children.delete(character);
          current = parent;
        }
      }
      draw(3, current, insertion ? "Mark the completed word." : deletion ? "Clear a matching terminal marker and prune unused branches." : "Check whether the requested branch or terminal marker exists.");
      if (!insertion && !deletion) return found && (prefix || current.word);
      const result: string[] = [];
      const collect = (entry: TrieNode, path: string) => {
        if (entry.word) result.push(path);
        entry.children.forEach((child, edge) => collect(child, path + edge));
      };
      collect(root, "");
      return result.sort();
    },
  });
}

export const dataStructureLessons = [
  heap("heapify"), heap("heap-insertion"), heap("heap-deletion"),
  segment("segment-tree-construction"), segment("segment-tree-range-query"), segment("segment-tree-point-update"), fenwick,
  trie("trie-insertion"), trie("trie-search"), trie("trie-prefix-search"), trie("trie-deletion"),
];

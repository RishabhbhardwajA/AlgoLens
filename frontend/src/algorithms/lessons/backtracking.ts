import type { CallFrame } from "@/engine/executionTypes";
import { fields, integer, numbers, requireInput, text } from "./inputs";
import { lesson, table } from "./lesson";

function frames(path: Array<number | string>): CallFrame[] {
  return path.map((choice, depth) => ({ id: String(depth), functionName: "search", line: 1, args: { choice }, localVariables: { depth } }));
}

type Enumeration = "subsets" | "subsets-ii" | "permutations" | "unique-permutations";
function enumerate(id: Enumeration) {
  const permutation = id === "permutations" || id === "unique-permutations";
  const duplicates = id === "subsets-ii" || id === "unique-permutations";
  return lesson({
    id, example: duplicates ? [1, 1, 2] : [1, 2, 3],
    output: permutation ? duplicates ? [[1, 1, 2], [1, 2, 1], [2, 1, 1]] : [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]
      : duplicates ? [[], [1], [1, 1], [1, 1, 2], [1, 2], [2]] : [[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]],
    constraints: `At most ${permutation ? 5 : 8} ${duplicates ? "possibly repeated" : "distinct"} integers.`,
    application: permutation ? "Explore distinct orderings of a small schedule." : "Enumerate optional feature groups.",
    pitfall: duplicates ? "Skip equal choices at the same depth while allowing repeated values down a branch." : "Track position to preserve the distinction between ordering and selection.",
    pseudocode: ["Record the current subset or a complete permutation.", "Choose a legal next value, recurse, and restore the previous state."],
    read(raw) {
      const values = numbers(raw, permutation ? 5 : 8);
      requireInput(duplicates || new Set(values).size === values.length, "Enter distinct values for this lesson.");
      return duplicates ? values.sort((a, b) => a - b) : values;
    },
    run(values, show) {
      const result: number[][] = [];
      const path: number[] = [];
      const used = values.map(() => false);
      const visit = (start: number) => {
        if (!permutation || path.length === values.length) {
          result.push([...path]);
          show(1, table("Choices and current path", [values, path]), "Record this valid selection.", { solutions: result.length }, frames(path));
        }
        if (permutation && path.length === values.length) return;
        for (let i = start; i < values.length; i++) {
          if (permutation && used[i]) continue;
          if (duplicates && i > start && values[i] === values[i - 1] && (!permutation || !used[i - 1])) continue;
          path.push(values[i]);
          used[i] = true;
          show(2, table("Choices and current path", [values, path], [0, i]), "Choose this value and descend one level.", {}, frames(path));
          visit(permutation ? 0 : i + 1);
          used[i] = false;
          path.pop();
        }
      };
      visit(0);
      return result;
    },
  });
}

type Combination = "combination-sum" | "combination-sum-ii" | "combination-sum-iii";
function combination(id: Combination) {
  const reuse = id === "combination-sum";
  const fixed = id === "combination-sum-iii";
  return lesson({
    id, example: fixed ? { k: 3, target: 9 } : { values: reuse ? [2, 3, 6, 7] : [1, 1, 2, 5, 6, 7, 10], target: reuse ? 7 : 8 },
    output: fixed ? [[1, 2, 6], [1, 3, 5], [2, 3, 4]] : reuse ? [[2, 2, 3], [7]] : [[1, 1, 6], [1, 2, 5], [1, 7], [2, 6]],
    constraints: fixed ? "Choose 1–9 distinct digits with a target from 1–45." : "Up to 8 positive integers and a target from 0–12. Duplicate candidates are collapsed for the reusable variant.",
    application: "Enumerate groups with a specified total.", pitfall: "Positive values allow pruning once a candidate exceeds the remaining sum.",
    pseudocode: ["Record a path when its sum and optional length match.", "Choose a legal candidate and recurse with the reduced target."],
    read(raw) {
      const input = fields(raw, fixed ? ["k", "target"] : ["values", "target"]);
      const values = fixed ? Array.from({ length: 9 }, (_, index) => index + 1) : numbers(input.values, 8, 1, 12).sort((a, b) => a - b);
      return {
        values: reuse ? [...new Set(values)] : values, target: integer(input.target, fixed ? 1 : 0, fixed ? 45 : 12, "Target"),
        k: fixed ? integer(input.k, 1, 9, "Number of digits") : null,
      };
    },
    run({ values, target, k }, show) {
      const result: number[][] = [];
      const path: number[] = [];
      const visit = (start: number, remaining: number) => {
        if (remaining === 0) {
          if (k === null || path.length === k) {
            result.push([...path]);
            show(1, table("Candidates and selected values", [values, path]), "The selected choices satisfy the requested total and length.", {}, frames(path));
          }
          return;
        }
        if (path.length === k) return;
        for (let i = start; i < values.length && values[i] <= remaining; i++) {
          if (i > start && values[i] === values[i - 1]) continue;
          path.push(values[i]);
          show(2, table("Candidates and selected values", [values, path], [0, i]), "Choose this candidate and reduce the remaining target.", { remaining: remaining - values[i] }, frames(path));
          visit(reuse ? i : i + 1, remaining - values[i]);
          path.pop();
        }
      };
      visit(0, target);
      return result;
    },
  });
}

const queens = lesson({
  id: "n-queens", example: 4, output: [[1, 3, 0, 2], [2, 0, 3, 1]], constraints: "Board size 1–6. Each result lists zero-based columns by row.",
  application: "Demonstrate constraint propagation in placement problems.", pitfall: "Reserve both diagonals when choosing a cell.",
  pseudocode: ["Place a queen in a column and diagonals that are all free.", "Record the board once every row is filled."],
  read: (raw) => integer(raw, 1, 6, "Board size"),
  run(size, show) {
    const path: number[] = [];
    const columns = new Set<number>();
    const upward = new Set<number>();
    const downward = new Set<number>();
    const result: number[][] = [];
    const board = () => Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => path[row] === col ? "Q" : null));
    const place = (row: number) => {
      if (row === size) {
        result.push([...path]);
        show(2, table("Completed board", board()), "Every row has one queen and none attack each other.", {}, frames(path));
        return;
      }
      for (let column = 0; column < size; column++) {
        if (columns.has(column) || upward.has(row + column) || downward.has(row - column)) continue;
        columns.add(column); upward.add(row + column); downward.add(row - column); path.push(column);
        show(1, table("Board under construction", board(), [row, column]), "Place a queen on a free column and two free diagonals.", {}, frames(path));
        place(row + 1);
        columns.delete(column); upward.delete(row + column); downward.delete(row - column); path.pop();
      }
    };
    place(0);
    return result;
  },
});

const parentheses = lesson({
  id: "generate-parentheses", example: 3, output: ["((()))", "(()())", "(())()", "()(())", "()()()"],
  constraints: "0–6 pairs. Zero pairs yields one empty string.", application: "Generate balanced bracket structures.", pitfall: "Never close more pairs than have opened.",
  pseudocode: ["Record a complete balanced string.", "Open a remaining pair or close an unmatched opening."],
  read: (raw) => integer(raw, 0, 6, "Number of pairs"),
  run(pairs, show) {
    const result: string[] = [];
    const visit = (value: string, open: number, close: number) => {
      const path = Array.from(value);
      if (close === pairs) {
        result.push(value);
        show(1, table("Balanced string", [path]), "Record this complete string.", {}, frames(path));
        return;
      }
      show(2, table("Valid bracket prefix", [path]), "Extend only through legal bracket choices.", { open, close }, frames(path));
      if (open < pairs) visit(value + "(", open + 1, close);
      if (close < open) visit(value + ")", open, close + 1);
    };
    visit("", 0, 0);
    return result;
  },
});

const hanoi = lesson({
  id: "tower-of-hanoi", example: 2, output: [[1, "A", "B"], [2, "A", "C"], [1, "B", "C"]],
  constraints: "0–8 disks. The return items are [disk, source, destination].", application: "Study recursion with an explicit stack invariant.", pitfall: "Only a smaller disk may be placed on a larger disk.",
  pseudocode: ["Move the smaller stack to the spare peg.", "Move the remaining disk to the destination.", "Move the smaller stack from the spare peg to the destination."],
  read: (raw) => integer(raw, 0, 8, "Number of disks"),
  run(disks, show) {
    const pegs = { A: Array.from({ length: disks }, (_, index) => disks - index), B: [] as number[], C: [] as number[] };
    type Peg = keyof typeof pegs;
    const moves: [number, Peg, Peg][] = [];
    const move = (count: number, from: Peg, to: Peg, spare: Peg, stack: number[]) => {
      if (count === 0) return;
      const path = [...stack, count];
      const view = () => table("Disks by peg", [pegs.A, pegs.B, pegs.C], undefined, undefined, { rowLabels: ["A", "B", "C"] });
      show(1, view(), "Clear the top disks through the spare peg.", { count, from, to, spare }, frames(path));
      move(count - 1, from, spare, to, path);
      pegs[from].pop();
      pegs[to].push(count);
      moves.push([count, from, to]);
      show(2, view(), "Move the exposed disk to its target peg.", { disk: count, from, to }, frames(path));
      show(3, view(), "Move the smaller stack from the spare peg to the target.", { count, from, to, spare }, frames(path));
      move(count - 1, spare, to, from, path);
    };
    move(disks, "A", "C", "B", []);
    return moves;
  },
});

const wordSearch = lesson({
  id: "word-search", example: { board: ["ABCE", "SFCS", "ADEE"], word: "ABCCED" }, output: true,
  constraints: "1–4 rows and columns. The word has 1–5 code points, or up to 6 on a board with at most 12 cells.",
  application: "Explore adjacency-constrained sequences.", pitfall: "Restore the visited status when a path fails.",
  pseudocode: ["Match the current letter and mark its cell before searching unvisited neighbors.", "Undo the mark when the current path fails."],
  read(raw) {
    const input = fields(raw, ["board", "word"]);
    requireInput(Array.isArray(input.board) && input.board.length >= 1 && input.board.length <= 4, "Enter 1–4 strings as board rows.");
    const board = input.board.map((row) => Array.from(text(row, 4, "Board row")));
    requireInput(board[0].length > 0 && board.every((row) => row.length === board[0].length), "Board rows must have the same nonzero length.");
    const word = Array.from(text(input.word, board.length * board[0].length <= 12 ? 6 : 5, "Word"));
    requireInput(word.length > 0, "Enter a nonempty word.");
    return { board, word };
  },
  run({ board, word }, show) {
    const used = board.map((row) => row.map(() => false));
    const path: Array<[number, number]> = [];
    const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const visit = (row: number, column: number, i: number): boolean => {
      if (board[row]?.[column] !== word[i] || used[row][column]) return false;
      used[row][column] = true;
      path.push([row, column]);
      const view = () => table("Letter search grid", board, [row, column], path.slice(0, -1));
      const stack = () => frames(path.map(([r, c]) => `${r},${c}`));
      show(1, view(), "Match this cell and add it to the current path.", { letter: word[i] }, stack());
      if (i === word.length - 1) return true;
      if (directions.some(([r, c]) => visit(row + r, column + c, i + 1))) return true;
      used[row][column] = false;
      path.pop();
      return false;
    };
    const frequency = new Map<string, number>();
    for (const letter of board.flat()) frequency.set(letter, (frequency.get(letter) ?? 0) + 1);
    for (const letter of word) {
      const count = frequency.get(letter) ?? 0;
      if (count === 0) return false;
      frequency.set(letter, count - 1);
    }
    return board.some((row, r) => row.some((_, c) => visit(r, c, 0)));
  },
});

export const backtrackingLessons = [
  enumerate("subsets"), enumerate("subsets-ii"), enumerate("permutations"), enumerate("unique-permutations"),
  combination("combination-sum"), combination("combination-sum-ii"), combination("combination-sum-iii"), queens, parentheses, hanoi, wordSearch,
];

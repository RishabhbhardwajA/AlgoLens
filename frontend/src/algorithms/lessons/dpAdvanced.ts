import { fields, integer, matrix, numbers, requireInput, text } from "./inputs";
import { lesson, table } from "./lesson";

const frog = lesson({
  id: "frog-jump", example: [0, 1, 3, 5, 6, 8, 12, 17], output: true,
  constraints: "1–20 strictly increasing stone positions starting at zero, up to position 1,000.",
  application: "Model reachability with movement rules that depend on the previous move.",
  pitfall: "Keep the last jump in the state. Two routes to the same stone can have different next moves.",
  pseudocode: ["Seed the starting stone with last jump zero.", "Propagate each positive jump k−1, k, or k+1 to an existing stone."],
  read(raw) {
    const stones = numbers(raw, 20, 0, 1000, 1);
    requireInput(stones[0] === 0 && stones.every((position, i) => i === 0 || position > stones[i - 1]), "Enter increasing stone positions starting at zero.");
    return stones;
  },
  run(stones, show) {
    const index = new Map(stones.map((position, i) => [position, i]));
    const jumps = stones.map(() => new Set<number>());
    const state = () => [stones, jumps.map((row) => [...row].join(", ") || null)];
    jumps[0].add(0);
    show(1, table("Stone positions and reachable jump lengths", state(), [1, 0]), "Begin at position zero with no previous jump.");
    for (let from = 0; from < stones.length; from++) {
      for (const previous of jumps[from]) {
        for (let jump = Math.max(1, previous - 1); jump <= previous + 1; jump++) {
          const to = index.get(stones[from] + jump);
          if (to === undefined || jumps[to].has(jump)) continue;
          jumps[to].add(jump);
          show(2, table("Stone positions and reachable jump lengths", state(), [1, to], [[1, from]]),
            "This jump lands on an existing stone and obeys the previous jump constraint.", { previous, jump });
        }
      }
    }
    return jumps[stones.length - 1].size > 0;
  },
});

const cherries = lesson({
  id: "cherry-pickup", example: [[0, 1, -1], [1, 0, -1], [1, 1, 1]], output: 5,
  constraints: "A square grid of side 1–6. Use −1 for blocked cells, 0 for empty cells, and 1 for cherries.",
  application: "Compute two coordinated routes that receive a reward only once per cell.",
  pitfall: "Reverse the return trip and compare both walkers at the same step. Count a shared cell once.",
  pseudocode: ["Seed the walkers together at the top-left corner.", "Advance both walkers one step and maximize over the four predecessor pairs.", "Read the destination pair, returning zero when unreachable."],
  read(raw) {
    const grid = matrix(raw, 6, -1, 1);
    requireInput(grid.length === grid[0].length, "Enter a square grid.");
    return grid;
  },
  run(grid, show) {
    const n = grid.length;
    const empty = () => Array.from({ length: n }, () => Array<number | null>(n).fill(null));
    let previous = empty();
    previous[0][0] = grid[0][0] < 0 ? null : grid[0][0];
    show(1, table("Walker row pairs at step zero", previous, [0, 0]), "Both walkers start in the same cell.");
    for (let sum = 1; sum <= 2 * n - 2; sum++) {
      const current = empty();
      const first = Math.max(0, sum - n + 1);
      const last = Math.min(sum, n - 1);
      for (let a = first; a <= last; a++) {
        if (grid[a][sum - a] < 0) continue;
        for (let b = first; b <= last; b++) {
          if (grid[b][sum - b] < 0) continue;
          const candidates = [[a, b], [a - 1, b], [a, b - 1], [a - 1, b - 1]];
          const best = Math.max(...candidates.map(([x, y]) => previous[x]?.[y] ?? -1));
          if (best < 0) continue;
          current[a][b] = best + grid[a][sum - a] + (a === b ? 0 : grid[b][sum - b]);
          show(2, table("Current and previous walker row pairs", [...current, ...previous], [a, b],
            candidates.flatMap(([x, y]) => previous[x]?.[y] == null ? [] : [[n + x, y]])),
            "Take the best reachable predecessor pair and include this step’s distinct cell rewards.", { step: sum, best });
        }
      }
      previous = current;
    }
    show(3, table("Destination pair", previous, [n - 1, n - 1]), "The final pair represents both paths reaching the same destination.");
    return previous[n - 1][n - 1] ?? 0;
  },
});

const palindromeCuts = lesson({
  id: "palindrome-partitioning-ii", example: "aab", output: 1,
  constraints: "Up to 28 Unicode code points. The empty string needs zero cuts.",
  application: "Split a sequence into the fewest symmetric segments.",
  pitfall: "Include the no-cut case when the entire current prefix is a palindrome.",
  pseudocode: ["Determine whether each interval has matching endpoints and a palindromic interior.", "Use every palindromic suffix to minimize the cuts for its prefix."],
  read: (raw) => Array.from(text(raw, 28)),
  run(characters, show) {
    const n = characters.length;
    const palindrome = Array.from({ length: n }, () => Array<boolean | null>(n).fill(null));
    const cuts = Array<number | null>(n + 1).fill(null);
    cuts[0] = -1;
    for (let end = 0; end < n; end++) {
      for (let start = end; start >= 0; start--) {
        palindrome[start][end] = characters[start] === characters[end] && (end - start < 2 || palindrome[start + 1][end - 1] === true);
        show(1, table("Palindrome intervals and prefix cuts", [...palindrome, cuts], [start, end],
          end - start < 2 ? [] : [[start + 1, end - 1]]), "Match both endpoints and check the already-computed interior.");
        if (!palindrome[start][end]) continue;
        cuts[end + 1] = Math.min(cuts[end + 1] ?? Infinity, cuts[start]! + 1);
        show(2, table("Palindrome intervals and prefix cuts", [...palindrome, cuts], [n, end + 1], [[start, end], [n, start]]),
          "Attach the palindromic suffix to an optimal partition of the preceding prefix.");
      }
    }
    return n === 0 ? 0 : cuts[n];
  },
});

const booleanWays = lesson({
  id: "boolean-parenthesization", example: "T|F&T^T", output: 2,
  constraints: "1–12 T/F literals using the binary operators &, |, and ^. Whitespace is ignored.",
  application: "Count expression groupings by evaluating every legal final split.",
  pitfall: "Track false counts too. They contribute to true combinations for XOR and OR.",
  pseudocode: ["Seed each single literal with its true and false counts.", "Combine left and right counts at each possible final operator."],
  read(raw) {
    const expression = text(raw, 70, "Expression").replace(/\s/g, "");
    requireInput(/^[TF](?:[&|^][TF]){0,11}$/.test(expression), "Use 1–12 T/F literals separated by &, |, or ^.");
    return expression;
  },
  run(expression, show) {
    const n = (expression.length + 1) / 2;
    const yes = Array.from({ length: n }, () => Array<number | null>(n).fill(null));
    const no = Array.from({ length: n }, () => Array<number | null>(n).fill(null));
    const state = () => [...yes, ...no];
    for (let i = 0; i < n; i++) {
      yes[i][i] = Number(expression[2 * i] === "T");
      no[i][i] = 1 - yes[i][i]!;
      show(1, table("True counts followed by false counts", state(), [i, i]), "A literal has exactly one evaluation.");
    }
    for (let size = 2; size <= n; size++) {
      for (let start = 0; start + size <= n; start++) {
        const end = start + size - 1;
        yes[start][end] = 0;
        no[start][end] = 0;
        for (let split = start; split < end; split++) {
          const lTrue = yes[start][split]!;
          const rTrue = yes[split + 1][end]!;
          const lFalse = no[start][split]!;
          const rFalse = no[split + 1][end]!;
          const operator = expression[2 * split + 1];
          const total = (lTrue + lFalse) * (rTrue + rFalse);
          const trueWays = operator === "&" ? lTrue * rTrue
            : operator === "|" ? total - lFalse * rFalse : lTrue * rFalse + lFalse * rTrue;
          yes[start][end]! += trueWays;
          no[start][end]! += total - trueWays;
          show(2, table("True counts followed by false counts", state(), [start, end],
            [[start, split], [split + 1, end], [n + start, split], [n + split + 1, end]]),
            "Each pair of left and right expressions has exactly one truth value under this operator.", { operator, trueWays, falseWays: total - trueWays });
        }
      }
    }
    return yes[0][n - 1];
  },
});

const eggs = lesson({
  id: "egg-dropping", example: { eggs: 2, floors: 10 }, output: 4,
  constraints: "1–8 eggs and 0–100 floors. Return the minimum worst-case number of drops.",
  application: "Choose measurements when a failed measurement can consume a resource.",
  pitfall: "Index by moves and available eggs. A broken egg and an intact egg cover disjoint search regions.",
  pseudocode: ["Initialize zero moves with zero distinguishable floors.", "For each additional move, combine the break region, current floor, and intact region."],
  read(raw) {
    const input = fields(raw, ["eggs", "floors"]);
    return { eggs: integer(input.eggs, 1, 8, "Eggs"), floors: integer(input.floors, 0, 100, "Floors") };
  },
  run({ eggs, floors }, show) {
    let moves = 0;
    const reach: number[][] = [Array<number>(eggs + 1).fill(0)];
    show(1, table("Floors covered by move and egg count", reach), "With no moves, no positive floor can be tested.");
    while (reach[moves][eggs] < floors) {
      const prior = reach[moves++];
      const row = [0];
      reach.push(row);
      for (let e = 1; e <= eggs; e++) {
        row.push(prior[e - 1] + 1 + prior[e]);
        show(2, table("Floors covered by move and egg count", reach, [moves, e], [[moves - 1, e - 1], [moves - 1, e]]),
          "The two outcomes partition the range around the floor tested now.");
      }
    }
    return moves;
  },
});

export const advancedDpLessons = [frog, cherries, palindromeCuts, booleanWays, eggs];

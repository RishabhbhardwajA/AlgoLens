import { fields, integer, numbers, requireInput, text } from "./inputs";
import { lesson, table } from "./lesson";

const row = (title: string, values: readonly (number | boolean | null)[], active: number, dependencies: number[] = []) =>
  table(title, [values], [0, active], dependencies.map((column) => [0, column]));

export const oneDimensionalLessons = [
  lesson({
    id: "min-cost-climbing-stairs", example: [10, 15, 20], output: 15,
    constraints: "2–36 nonnegative step costs, each at most 100.", application: "Planning a route with fees at intermediate stops.",
    randomInput: () => Array.from({ length: 6 }, () => 1 + Math.floor(Math.random() * 20)),
    pitfall: "The top is one position past the last paid step.",
    pseudocode: ["Set the costs of reaching positions 0 and 1 to zero.", "For each i, choose the cheaper predecessor after paying its step cost."],
    read: (raw) => numbers(raw, 36, 0, 100, 2),
    run(costs, show) {
      const dp: (number | null)[] = Array(costs.length + 1).fill(null);
      dp[0] = dp[1] = 0;
      show(1, row("Minimum cost to reach position", dp, 1, [0]), "Either of the first two positions can be entered for free.");
      for (let i = 2; i <= costs.length; i++) {
        const one = dp[i - 1]! + costs[i - 1], two = dp[i - 2]! + costs[i - 2];
        dp[i] = Math.min(one, two);
        show(2, row("Minimum cost to reach position", dp, i, [i - 1, i - 2]), "The best way to reach this position must use one of these two jumps.", { one, two });
      }
      return dp[costs.length];
    },
  }),
  ...[false, true].map((circular) => lesson({
    id: circular ? "house-robber-ii" : "house-robber", example: circular ? [2, 3, 2] : [2, 7, 9, 3, 1],
    output: circular ? 3 : 12, constraints: "0–36 nonnegative values, each at most 100.",
    randomInput: () => Array.from({ length: 8 }, () => Math.floor(Math.random() * 12)),
    application: "Choose profitable facilities subject to adjacency restrictions.",
    pitfall: circular ? "The first and last houses are also adjacent." : "Skipping one house does not require taking its neighbor.",
    pseudocode: [
      circular ? "For a circle of two or more houses, exclude one endpoint in each of two passes." : "Start with an empty prefix worth zero.",
      "For each house, compare skipping it with taking it after the best prefix ending two positions earlier.",
    ],
    read: (raw) => numbers(raw, 36, 0),
    run(houses, show) {
      const ranges = circular && houses.length > 1 ? [[0, houses.length - 1], [1, houses.length]] : [[0, houses.length]];
      let best = 0;
      for (const [start, end] of ranges) {
        const dp: (number | null)[] = Array(end - start + 1).fill(null);
        dp[0] = 0;
        const title = `Best prefixes of houses [${start}, ${end})`;
        show(1, row(title, dp, 0), "The empty prefix contributes zero.", { start, end });
        for (let offset = 1; offset < dp.length; offset++) {
          const skip = dp[offset - 1]!;
          const take = (offset >= 2 ? dp[offset - 2]! : 0) + houses[start + offset - 1];
          dp[offset] = Math.max(skip, take);
          show(2, row(title, dp, offset, offset >= 2 ? [offset - 2, offset - 1] : [0]),
            "An optimal prefix either uses this house or leaves it out.", { skip, take });
        }
        best = Math.max(best, dp[dp.length - 1]!);
      }
      return best;
    },
  })),
  lesson({
    id: "decode-ways", example: "226", output: 3, constraints: "Up to 36 decimal digits. Empty input returns zero.",
    application: "Counting possible interpretations of a simple variable-length encoding.",
    pitfall: "A zero cannot be decoded on its own, and only 10 through 26 are valid two-digit codes.",
    pseudocode: ["Seed the empty prefix with one way to extend it.", "Add valid one-digit and two-digit extensions to each prefix."],
    read(raw) {
      const digits = text(raw, 36);
      requireInput(/^\d*$/.test(digits), "Use decimal digits only.");
      return digits;
    },
    run(digits, show) {
      const dp: (number | null)[] = Array(digits.length + 1).fill(null);
      dp[0] = 1;
      show(1, row("Decodings by prefix length", dp, 0), "The empty prefix is the starting state.");
      for (let i = 1; i <= digits.length; i++) {
        const pair = i >= 2 ? Number(digits.slice(i - 2, i)) : 0;
        const deps = [...(digits[i - 1] !== "0" ? [i - 1] : []), ...(pair >= 10 && pair <= 26 ? [i - 2] : [])];
        dp[i] = deps.reduce((sum, previous) => sum + dp[previous]!, 0);
        show(2, row("Decodings by prefix length", dp, i, deps), "Valid final codes are disjoint, so their prefix counts add.", { pair });
      }
      return digits.length ? dp[digits.length] : 0;
    },
  }),
  ...[false, true].map((product) => lesson({
    id: product ? "maximum-product-subarray" : "maximum-subarray",
    example: product ? [2, 3, -2, 4] : [-2, 1, -3, 4, -1, 2, 1, -5, 4], output: 6,
    constraints: product ? "1–12 integers from −10 to 10." : "1–36 integers from −100 to 100.",
    application: product ? "Finding the strongest cumulative multiplicative effect over a contiguous interval." : "Finding the strongest contiguous gain in a time series.",
    pitfall: product ? "Multiplying by a negative reverses the order. Keep both extrema." : "An all-negative input still requires a nonempty answer.",
    pseudocode: ["Initialize the answer from the first element.", product
      ? "Compare starting over with extending both the previous minimum and maximum products."
      : "Choose between starting a new interval and extending the best interval ending at the previous index."],
    read: (raw) => numbers(raw, product ? 12 : 36, product ? -10 : -100, product ? 10 : 100, 1),
    run(input, show) {
      const high: (number | null)[] = Array(input.length).fill(null);
      const low: (number | null)[] = Array(input.length).fill(null);
      let best = input[0];
      for (const [index, value] of input.entries()) {
        const candidates = [value];
        if (index > 0) {
          candidates.push(product ? high[index - 1]! * value : high[index - 1]! + value);
          if (product) candidates.push(low[index - 1]! * value);
        }
        high[index] = Math.max(...candidates);
        low[index] = Math.min(...candidates);
        best = Math.max(best, high[index]!);
        show(index ? 2 : 1, table("Ending at each index", product ? [high, low] : [high], [0, index],
          index ? (product ? [[0, index - 1], [1, index - 1]] : [[0, index - 1]]) : [],
          { rowLabels: product ? ["Maximum", "Minimum"] : ["Maximum"] }),
        "Every subarray ending here starts here or extends one ending immediately before it.", { value, candidates, best });
      }
      return best;
    },
  })),
  lesson({
    id: "perfect-squares", example: 12, output: 3, constraints: "An integer from 0 through 64.",
    application: "Minimum-cost decomposition into reusable pieces.",
    pitfall: "Repeated squares are allowed. Only consider squares no larger than the current target.",
    pseudocode: ["Set the count for zero to zero.", "Choose the smallest count among remainders after subtracting one square."],
    read: (raw) => integer(raw, 0, 64, "Target"),
    run(target, show) {
      const dp: (number | null)[] = Array(target + 1).fill(null);
      dp[0] = 0;
      show(1, row("Minimum squares by sum", dp, 0), "Zero needs no squares.");
      for (let i = 1; i <= target; i++) {
        const deps: number[] = [];
        for (let k = 1; k * k <= i; k++) deps.push(i - k * k);
        dp[i] = 1 + Math.min(...deps.map((dep) => dp[dep]!));
        show(2, row("Minimum squares by sum", dp, i, deps), "The final square adds one to the best remainder.");
      }
      return dp[target];
    },
  }),
  lesson({
    id: "integer-break", example: 10, output: 36, constraints: "An integer from 2 through 40.",
    application: "Balancing integer-sized factors under a fixed total.",
    pitfall: "The final answer must include a split even when an unsplit remainder is better inside a subproblem.",
    pseudocode: ["Seed the table for values below two.", "For each split, take the better of leaving the remainder intact or splitting it."],
    read: (raw) => integer(raw, 2, 40, "Value"),
    run(n, show) {
      const dp: (number | null)[] = Array(n + 1).fill(null);
      dp[0] = dp[1] = 0;
      show(1, row("Maximum product after a required split", dp, 1), "Amounts below two have no split.");
      for (let i = 2; i <= n; i++) {
        let best = 0, remainder = 1;
        for (let left = 1; left < i; left++) {
          const candidate = left * Math.max(i - left, dp[i - left]!);
          if (candidate > best) { best = candidate; remainder = i - left; }
        }
        dp[i] = best;
        show(2, row("Maximum product after a required split", dp, i, [remainder]), "Compare an intact remainder with its best split.", { left: i - remainder, remainder });
      }
      return dp[n];
    },
  }),
  lesson({
    id: "word-break", example: { text: "applepenapple", words: ["apple", "pen"] }, output: true,
    constraints: "Up to 48 characters and 24 nonempty dictionary words of at most 16 characters.",
    application: "Segment an unspaced identifier or a text stream using a dictionary.",
    pitfall: "A matching word is useful only if the text before it can also be segmented.",
    pseudocode: ["Mark the empty prefix reachable.", "Check whether a reachable prefix and a dictionary word cover each longer prefix."],
    read(raw) {
      const input = fields(raw, ["text", "words"]);
      requireInput(Array.isArray(input.words) && input.words.length <= 24, "Enter up to 24 dictionary words.");
      const words = input.words.map((word) => text(word, 16, "Word"));
      requireInput(words.every(Boolean), "Dictionary words must be nonempty.");
      return { value: Array.from(text(input.text, 48)), words: new Set(words) };
    },
    run({ value, words }, show) {
      const dp: (boolean | null)[] = Array(value.length + 1).fill(null);
      dp[0] = true;
      show(1, row("Segmentable prefixes", dp, 0), "No words are needed to cover the empty prefix.");
      for (let end = 1; end <= value.length; end++) {
        let split = end - 1;
        while (split >= 0 && (!dp[split] || !words.has(value.slice(split, end).join("")))) split--;
        dp[end] = split >= 0;
        show(2, row("Segmentable prefixes", dp, end, split >= 0 ? [split] : []), split >= 0
          ? "A dictionary word extends a reachable prefix." : "No reachable prefix has a matching final word.",
        { split, word: split >= 0 ? value.slice(split, end).join("") : null });
      }
      return dp[value.length];
    },
  }),
  lesson({
    id: "delete-and-earn", example: [2, 2, 3, 3, 3, 4], output: 9,
    constraints: "0–36 integers from 0 through 50.", application: "Optimize scoring when choosing one value disables neighboring values.",
    pitfall: "Duplicates contribute all of their value if that bucket is chosen.",
    pseudocode: ["Aggregate points earned at each value.", "Choose between skipping a bucket and taking it with the best non-adjacent buckets."],
    read: (raw) => numbers(raw, 36, 0, 50),
    run(input, show) {
      const totals: number[] = Array(Math.max(0, ...input) + 1).fill(0);
      for (const value of input) totals[value] += value;
      const dp: (number | null)[] = totals.map(() => null);
      show(1, table("Value buckets", [totals, dp], undefined, [], { rowLabels: ["Points", "Best"] }), "Equal values belong to a single bucket.");
      for (let i = 0; i < totals.length; i++) {
        dp[i] = Math.max(dp[i - 1] ?? 0, totals[i] + (dp[i - 2] ?? 0));
        const deps: [number, number][] = [[0, i]];
        if (i >= 1) deps.push([1, i - 1]);
        if (i >= 2) deps.push([1, i - 2]);
        show(2, table("Value buckets", [totals, dp], [1, i], deps, { rowLabels: ["Points", "Best"] }), "Taking this bucket excludes the immediately smaller bucket.");
      }
      return dp[dp.length - 1];
    },
  }),
];

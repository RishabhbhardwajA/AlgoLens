import { numbers } from "./inputs";
import { lesson, table } from "./lesson";

function subsequence(
  id: string,
  example: number[],
  output: number,
  mode: "increasing" | "decreasing" | "count" | "bitonic"
) {
  return lesson({
    id, example, output, constraints: "0–36 integers from −1000 to 1000. Equal values do not extend a strict sequence.",
    application: "Find consistently increasing or decreasing observations in noisy series.",
    pitfall: mode === "count" ? "Equal-length predecessors add counts instead of replacing them." : "A subsequence can skip indices.",
    pseudocode: ["Each individual element forms a sequence of length one.",
      "For each endpoint, examine every earlier element that can extend a strict sequence.",
      "For a bitonic sequence, repeat from right to left and join both lengths at the peak."],
    read: (raw) => numbers(raw, 36, -1000, 1000),
    run(list, show) {
      const lengths = list.map(() => 1), counts = list.map(() => 1), falling = list.map(() => 1);
      const title = "Subsequence length by index";
      const labels = { rowLabels: ["Input", mode === "decreasing" ? "Decreasing" : "Increasing",
        mode === "count" ? "Count" : "Falling"] };
      const display = (index: number, active: number, dependencies: number[], line: number) =>
        show(line, table(title, [list, lengths, mode === "count" ? counts : falling], [active, index],
          dependencies.map((j) => [active, j]), labels), line === 3
          ? "A smaller later value can extend the falling side."
          : "Smaller predecessors extend an increasing sequence. Larger predecessors extend a decreasing sequence.");
      if (list.length) show(1, table(title, [list, lengths], undefined), "Every element starts a sequence.");
      for (let i = 0; i < list.length; i++) {
        const predecessors: number[] = [];
        for (let j = 0; j < i; j++) {
          if (!(mode === "decreasing" ? list[j] > list[i] : list[j] < list[i])) continue;
          predecessors.push(j);
          const option = lengths[j] + 1;
          if (option > lengths[i]) { lengths[i] = option; counts[i] = counts[j]; }
          else if (option === lengths[i]) counts[i] += counts[j];
        }
        display(i, 1, predecessors, 2);
      }
      if (mode === "bitonic") {
        for (let i = list.length - 1; i >= 0; i--) {
          const successors: number[] = [];
          for (let j = i + 1; j < list.length; j++) {
            if (list[j] >= list[i]) continue;
            successors.push(j);
            falling[i] = Math.max(falling[i], falling[j] + 1);
          }
          display(i, 2, successors, 3);
        }
        return Math.max(0, ...lengths.map((length, i) => length + falling[i] - 1));
      }
      const longest = Math.max(0, ...lengths);
      return mode === "count" ? counts.reduce((sum, count, i) => sum + (lengths[i] === longest ? count : 0), 0) : longest;
    },
  });
}

export const subsequenceLessons = [
  subsequence("longest-increasing-subsequence", [10, 9, 2, 5, 3, 7, 101, 18], 4, "increasing"),
  subsequence("longest-decreasing-subsequence", [9, 4, 3, 2, 5, 4, 3], 4, "decreasing"),
  subsequence("longest-bitonic-subsequence", [1, 11, 2, 10, 4, 5, 2, 1], 6, "bitonic"),
  subsequence("number-of-longest-increasing-subsequences", [1, 3, 5, 4, 7], 2, "count"),
  lesson({
    id: "largest-divisible-subset", example: [1, 2, 4, 8, 9], output: [1, 2, 4, 8],
    constraints: "0–36 positive integers, each at most 1000.", application: "Group compatible periods that divide one another.",
    pitfall: "Keep predecessors so the answer can be reconstructed from its endpoint.",
    pseudocode: ["Consider values in ascending order with a best length of one each.",
      "Extend a predecessor only when it divides the current value.",
      "Follow parent indices from the longest endpoint and reverse the chain."],
    read: (raw) => numbers(raw, 36, 1, 1000),
    run(input, show) {
      const list = [...input].sort((a, b) => a - b), lengths = list.map(() => 1), parent = list.map(() => -1);
      const title = "Divisibility chain";
      show(1, table(title, [list, lengths, parent]), "Ascending order lets each earlier divisor extend an existing chain.");
      let end = -1;
      for (let i = 0; i < list.length; i++) {
        const deps: [number, number][] = [];
        for (let j = 0; j < i; j++) {
          if (list[i] % list[j] !== 0) continue;
          deps.push([1, j]);
          if (lengths[j] + 1 > lengths[i]) { lengths[i] = lengths[j] + 1; parent[i] = j; }
        }
        if (end === -1 || lengths[i] > lengths[end]) end = i;
        show(2, table(title, [list, lengths, parent], [1, i], deps, { rowLabels: ["Value", "Length", "Parent"] }),
          "Transitive divisibility preserves compatibility with the entire previous chain.");
      }
      const chain: number[] = [];
      for (let i = end; i >= 0; i = parent[i]) {
        chain.push(list[i]);
        show(3, table(title, [list, lengths, parent], [2, i]), "Follow the parent to reconstruct the previous value.", { chain });
      }
      return chain.reverse();
    },
  }),
];

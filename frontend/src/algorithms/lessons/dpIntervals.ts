import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson, table } from "./lesson";
import type { TraceCoordinate } from "@/engine/executionTypes";

type Mode = "chain" | "burst" | "cut";
function interval(mode: Mode) {
  return lesson({
    id: mode === "chain" ? "matrix-chain-multiplication" : mode === "burst" ? "burst-balloons" : "minimum-cost-cut-stick",
    example: mode === "chain" ? [40, 20, 30, 10, 30] : mode === "burst" ? [3, 1, 5, 8] : { length: 7, cuts: [1, 3, 4, 5] },
    output: mode === "chain" ? 26000 : mode === "burst" ? 167 : 16,
    constraints: "At most 22 dimensions, balloons, or distinct interior cuts. Values are integers.",
    application: "Choose an order of independent suboperations to optimize total cost or reward.",
    pitfall: mode === "burst" ? "Consider the last balloon in an interval. Its neighbors are then fixed." : "Combine subinterval costs with the cost of the current split.",
    pseudocode: ["Use zero cost for intervals with at most two boundaries.",
      "For wider intervals, try every interior split and combine both smaller intervals.",
      "Record the best split value for the current interval."],
    read(raw) {
      if (mode === "chain") return numbers(raw, 22, 1, 100, 2);
      if (mode === "burst") return [1, ...numbers(raw, 22, 0, 100), 1];
      const input = fields(raw, ["length", "cuts"]);
      const length = integer(input.length, 1, 1000, "Stick length");
      const cuts = numbers(input.cuts, 22, 1, length - 1);
      requireInput(new Set(cuts).size === cuts.length, "Cut positions must be distinct.");
      return [0, ...cuts.sort((a, b) => a - b), length];
    },
    run(values, show) {
      const n = values.length;
      const dp: (number | null)[][] = values.map(() => values.map(() => null));
      for (let i = 0; i < n - 1; i++) dp[i][i + 1] = 0;
      const title = "Best score between boundary indices";
      show(1, table(title, dp), "An interval with adjacent boundaries has no split.");
      for (let width = 2; width < n; width++) {
        for (let left = 0; left + width < n; left++) {
          const right = left + width;
          let best = mode === "burst" ? -Infinity : Infinity;
          let selected = left + 1;
          for (let middle = left + 1; middle < right; middle++) {
            const weight = mode === "cut" ? values[right] - values[left] : values[left] * values[middle] * values[right];
            const candidate = dp[left][middle]! + dp[middle][right]! + weight;
            if (mode === "burst" ? candidate > best : candidate < best) { selected = middle; best = candidate; }
          }
          dp[left][right] = best;
          const deps: TraceCoordinate[] = [[left, selected], [selected, right]];
          show(3, table(title, dp, [left, right], deps), "The best split divides the interval into two already solved intervals.",
            { selected, leftBoundary: values[left], rightBoundary: values[right], best });
        }
      }
      return dp[0][n - 1];
    },
  });
}

export const intervalLessons = [
  interval("chain"), interval("burst"), interval("cut"),
  lesson({
    id: "weighted-interval-scheduling", example: [[1, 3, 5], [2, 5, 6], [4, 6, 5], [6, 7, 4]], output: 14,
    constraints: "Up to 36 [start, end, value] triples. Start must precede end. Touching endpoints are compatible.",
    application: "Schedule paid jobs on a shared machine without overlap.",
    pitfall: "Find the last interval ending at or before the start, not merely the immediately preceding interval.",
    pseudocode: ["Sort by end time and seed the empty schedule.", "Binary-search for a compatible predecessor and compare take with skip."],
    read(raw) {
      requireInput(Array.isArray(raw) && raw.length <= 36, "Enter up to 36 intervals.");
      return raw.map((item) => {
        const [start, end, value] = numbers(item, 3, 0, 100, 3);
        requireInput(start < end, "An interval start must precede its end.");
        return { start, end, value };
      });
    },
    run(input, show) {
      const intervals = [...input].sort((a, b) => a.end - b.end);
      const dp: (number | null)[] = Array(intervals.length + 1).fill(null);
      dp[0] = 0;
      show(1, table("Maximum revenue by prefix", [dp], [0, 0]), "An empty schedule earns zero.");
      for (const [i, interval] of intervals.entries()) {
        let low = 0, high = i;
        while (low < high) {
          const mid = Math.floor((low + high) / 2);
          if (intervals[mid].end <= interval.start) low = mid + 1;
          else high = mid;
        }
        const take = interval.value + dp[low]!, skip = dp[i]!;
        dp[i + 1] = Math.max(take, skip);
        show(2, table("Maximum revenue by prefix", [dp], [0, i + 1], [[0, low], [0, i]]),
          "Taking the current job leaves only the compatible prefix available.", { interval, take, skip });
      }
      return dp[intervals.length];
    },
  }),
];

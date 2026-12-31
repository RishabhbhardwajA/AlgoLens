import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson, table } from "./lesson";

type CapacityMode = "once" | "repeat" | "rod";
function capacity(mode: CapacityMode) {
  const rod = mode === "rod", repeat = mode !== "once";
  return lesson({
    id: rod ? "rod-cutting" : repeat ? "unbounded-knapsack" : "zero-one-knapsack",
    example: rod ? [1, 5, 8, 9] : { weights: [2, 3, 4], values: [4, 5, 7], capacity: 6 },
    output: rod ? 10 : repeat ? 12 : 11,
    constraints: rod ? "1–14 nonnegative prices for lengths 1 through n." : "Up to 14 items with positive weights, nonnegative values and capacity 0–40.",
    application: rod ? "Optimize revenue when cutting material into standardized lengths." : "Allocate capacity to maximize total value.",
    pitfall: repeat ? "Taking an item uses the current row at a smaller capacity." : "Taking an item uses the previous row so it cannot be reused.",
    pseudocode: ["Seed the row with no available items.",
      repeat ? "Compare skipping this item with reusing it from the current row at a smaller capacity."
        : "Compare skipping this item with taking it once from the previous row at a smaller capacity."],
    read(raw) {
      if (rod) {
        const prices = numbers(raw, 14, 0, 100, 1);
        return { weights: prices.map((_, i) => i + 1), values: prices, capacity: prices.length };
      }
      const input = fields(raw, ["weights", "values", "capacity"]);
      const weights = numbers(input.weights, 14, 1, 40), values = numbers(input.values, 14, 0);
      requireInput(weights.length === values.length, "Each weight needs a matching value.");
      return { weights, values, capacity: integer(input.capacity, 0, 40, "Capacity") };
    },
    run({ weights, values, capacity: limit }, show) {
      const dp: (number | null)[][] = Array.from({ length: weights.length + 1 }, () => Array(limit + 1).fill(null));
      dp[0].fill(rod ? null : 0);
      dp[0][0] = 0;
      show(1, table("Best value by items and capacity", dp, [0, 0]), "With no items, zero capacity is the only exact fill.");
      for (let i = 1; i <= weights.length; i++) {
        for (let c = 0; c <= limit; c++) {
          const previous = repeat ? i : i - 1, room = c - weights[i - 1];
          const skip = dp[i - 1][c], remainder = room >= 0 ? dp[previous][room] : null;
          const take = remainder === null ? null : remainder + values[i - 1];
          dp[i][c] = take === null ? skip : skip === null ? take : Math.max(skip, take);
          show(2, table("Best value by items and capacity", dp, [i, c],
            room >= 0 ? [[i - 1, c], [previous, room]] : [[i - 1, c]]),
          "The chosen value is the best feasible option for this item prefix.", { skip, take });
        }
      }
      return dp[weights.length][limit];
    },
  });
}

type SubsetMode = "exists" | "partition" | "count" | "difference" | "signs";
function subsets(id: string, mode: SubsetMode, example: unknown, output: unknown) {
  const specified = mode === "exists" || mode === "count" || mode === "signs";
  return lesson({
    id, example, output, constraints: "Up to 14 nonnegative integers totaling at most 40. Sum targets are bounded to ±40.",
    application: mode === "signs" ? "Count balanced assignments with a signed offset." : "Select or count allocations that meet a sum constraint.",
    pitfall: "The take and skip cases both use the previous row. Zeros double counts because their positions are distinct.",
    pseudocode: ["Convert the goal to candidate subset sums and seed the empty subset.",
      "Add counts from skipping or taking the next value.",
      mode === "difference" ? "Find the closest reachable lower-half sum and compare the two groups." : "Read the count or reachability at the requested target."],
    read(raw) {
      const input = specified ? fields(raw, ["values", "target"]) : { values: raw, target: 0 };
      const values = numbers(input.values, 14, 0, 40), sum = values.reduce((a, b) => a + b, 0);
      requireInput(sum <= 40, "The values must sum to no more than 40.");
      return { values, sum, target: integer(input.target, mode === "signs" ? -40 : 0, 40, "Target") };
    },
    run({ values, sum, target }, show) {
      const goal = mode === "signs" ? (sum + target) / 2
        : mode === "partition" ? sum / 2 : mode === "difference" ? Math.floor(sum / 2) : target;
      if (!Number.isInteger(goal) || goal < 0 || goal > sum) {
        show(1, table("Impossible sum", [[sum, target]], [0, 1], [], { columnLabels: ["Total", "Requested"] }),
          "This goal cannot be reached because of the total value or parity.", { goal });
        return mode === "count" || mode === "signs" ? 0 : false;
      }
      const dp: (number | null)[][] = Array.from({ length: values.length + 1 }, () => Array(goal + 1).fill(null));
      dp[0].fill(0); dp[0][0] = 1;
      show(1, table("Subset counts by prefix and sum", dp, [0, 0]), "There is exactly one empty subset.");
      for (let i = 1; i <= values.length; i++) {
        for (let c = 0; c <= goal; c++) {
          const withValue = c - values[i - 1];
          dp[i][c] = dp[i - 1][c]! + (withValue >= 0 ? dp[i - 1][withValue]! : 0);
          show(2, table("Subset counts by prefix and sum", dp, [i, c],
            withValue >= 0 ? [[i - 1, c], [i - 1, withValue]] : [[i - 1, c]]),
          "Include and exclude are disjoint choices for the current index.", { value: values[i - 1] });
        }
      }
      let answer = goal;
      if (mode === "difference") while (!dp[values.length][answer]) answer--;
      const count = dp[values.length][answer]!;
      show(3, table("Subset counts by prefix and sum", dp, [values.length, answer]), "Read the answer from the row containing all values.", { answer, count });
      if (mode === "difference") return sum - 2 * answer;
      return mode === "count" || mode === "signs" ? count : count > 0;
    },
  });
}

function coinLesson(mode: "min" | "unordered" | "ordered") {
  return lesson({
    id: mode === "min" ? "coin-change-minimum-coins" : mode === "unordered" ? "coin-change-number-of-ways" : "combination-sum-iv",
    example: { coins: [1, 2, 5], amount: 5 }, output: mode === "min" ? 1 : mode === "unordered" ? 4 : 9,
    constraints: "Up to 14 distinct positive denominations. Amount 0–40.",
    application: "Count or optimize repeated selections that exactly reach a total.",
    pitfall: mode === "ordered" ? "Iterate amounts first to distinguish sequences by their last value." : "Iterate denominations first when counting unordered combinations.",
    pseudocode: ["Seed amount zero and mark all other amounts unreachable or without solutions.",
      mode === "ordered" ? "For each amount, sum possibilities ending with each denomination." : "For each denomination, scan reachable totals in ascending order."],
    read(raw) {
      const input = fields(raw, ["coins", "amount"]);
      const coins = numbers(input.coins, 14, 1, 40);
      requireInput(new Set(coins).size === coins.length, "Denominations must be distinct.");
      return { coins, amount: integer(input.amount, 0, 40, "Amount") };
    },
    run({ coins, amount }, show) {
      const dp: (number | null)[] = Array(amount + 1).fill(mode === "min" ? null : 0);
      dp[0] = mode === "min" ? 0 : 1;
      const title = mode === "min" ? "Minimum coins by amount" : "Ways by amount";
      show(1, table(title, [dp], [0, 0]), "The base case represents the empty selection.");
      function update(sum: number, coin: number) {
        const previous = dp[sum - coin], current = dp[sum];
        dp[sum] = mode === "min" ? previous === null ? current : Math.min(current ?? Infinity, previous + 1) : current! + previous!;
        show(2, table(title, [dp], [0, sum], [[0, sum - coin]]),
          "Removing one coin leaves the highlighted smaller amount.", { coin, previous, current });
      }
      if (mode === "ordered") {
        for (let sum = 1; sum <= amount; sum++) for (const coin of coins) if (coin <= sum) update(sum, coin);
      } else {
        for (const coin of coins) for (let sum = coin; sum <= amount; sum++) update(sum, coin);
      }
      return dp[amount] ?? -1;
    },
  });
}

export const capacityLessons = [
  capacity("once"), capacity("repeat"), capacity("rod"),
  subsets("subset-sum", "exists", { values: [3, 4, 5, 2], target: 9 }, true),
  subsets("equal-sum-partition", "partition", [1, 5, 11, 5], true),
  subsets("count-subsets-with-given-sum", "count", { values: [1, 2, 3, 3], target: 6 }, 3),
  subsets("minimum-subset-sum-difference", "difference", [1, 6, 11, 5], 1),
  subsets("target-sum", "signs", { values: [1, 1, 1, 1, 1], target: 3 }, 5),
  coinLesson("min"), coinLesson("unordered"), coinLesson("ordered"),
];

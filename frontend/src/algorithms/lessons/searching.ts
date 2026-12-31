import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson, table } from "./lesson";
import { partition } from "./sorting";

function bound(upper: boolean) {
  return lesson({
    id: upper ? "upper-bound" : "lower-bound", example: { array: [1, 2, 2, 2, 4], target: 2 },
    output: upper ? 4 : 1, constraints: "Up to 60 sorted integers. The returned insertion index may be the array length.",
    application: "Find the endpoints of a range of equal keys in a sorted index.",
    pitfall: upper ? "Equal values belong before the upper bound." : "Equal values remain candidates for the lower bound.",
    pseudocode: ["Set the candidate interval to [0, n).", "Compare the midpoint and retain the half that can contain the insertion boundary."],
    read(raw) {
      const input = fields(raw, ["array", "target"]), list = numbers(input.array, 60);
      requireInput(list.every((value, i) => !i || list[i - 1] <= value), "The array must be sorted.");
      return { list, target: integer(input.target, -100, 100, "Target") };
    },
    run({ list, target }, show) {
      let low = 0, high = list.length;
      show(1, table("Sorted values", [list]), "The boundary can be any insertion position.", { low, high });
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (list[mid] < target || (upper && list[mid] === target)) low = mid + 1;
        else high = mid;
        show(2, table("Sorted values", [list], [0, mid]), "The comparison rules out one side of the candidate interval.", { low, high, target });
      }
      return low;
    },
  });
}

export const searchingLessons = [
  bound(false), bound(true),
  lesson({
    id: "rotated-array-search", example: { array: [4, 5, 6, 7, 0, 1, 2], target: 0 }, output: 4,
    constraints: "A rotation of at most 60 distinct ascending integers.",
    application: "Search a cyclically shifted index without undoing the shift.",
    pitfall: "Determine which half is sorted before using endpoint comparisons.",
    pseudocode: ["Initialize the full candidate range.", "Identify the sorted half and compare the target against its endpoints."],
    read(raw) {
      const input = fields(raw, ["array", "target"]), list = numbers(input.array, 60);
      let drops = 0;
      for (let i = 0; i < list.length; i++) if (list[i] > list[(i + 1) % list.length]) drops++;
      requireInput(drops <= 1 && new Set(list).size === list.length, "Use a rotated ascending array of distinct values.");
      return { list, target: integer(input.target, -100, 100, "Target") };
    },
    run({ list, target }, show) {
      let low = 0, high = list.length - 1;
      show(1, table("Rotated values", [list]), "Start with the full range.");
      while (low <= high) {
        const mid = Math.floor((low + high) / 2), value = list[mid];
        show(2, table("Rotated values", [list], [0, mid], [[0, low], [0, high]]), "One of the two halves remains sorted.", { low, high, target });
        if (value === target) return mid;
        if (list[low] <= value) {
          if (list[low] <= target && target < value) high = mid - 1;
          else low = mid + 1;
        } else if (value < target && target <= list[high]) low = mid + 1;
        else high = mid - 1;
      }
      return -1;
    },
  }),
  lesson({
    id: "ship-packages-capacity", example: { weights: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], days: 5 }, output: 15,
    constraints: "1–60 positive package weights through 100 and a deadline of 1–60 days.",
    application: "Size a delivery resource to satisfy a deadline under fixed package ordering.",
    pitfall: "Check a candidate by greedily filling each day in order. Do not sort the weights.",
    pseudocode: ["Bound the answer by the largest weight and the sum of all weights.",
      "Try the middle capacity and retain the half that can contain the minimum feasible answer."],
    read(raw) {
      const input = fields(raw, ["weights", "days"]);
      return { weights: numbers(input.weights, 60, 1, 100, 1), days: integer(input.days, 1, 60, "Days") };
    },
    run({ weights, days }, show) {
      let low = Math.max(...weights), high = weights.reduce((sum, weight) => sum + weight, 0);
      show(1, table("Packages in order", [weights]), "The largest package must fit, and total weight always suffices.", { low, high });
      while (low < high) {
        const capacity = Math.floor((low + high) / 2), batches = [0];
        for (const weight of weights) {
          const index = batches.length - 1;
          if (batches[index] + weight > capacity) batches.push(weight);
          else batches[index] += weight;
        }
        if (batches.length <= days) high = capacity;
        else low = capacity + 1;
        show(2, table("Weight shipped per day", [batches]), "Feasibility is monotone in capacity.", { capacity, daysUsed: batches.length, low, high });
      }
      return low;
    },
  }),
  lesson({
    id: "quickselect", example: { array: [7, 1, 4, 4, 2], k: 3 }, output: 4,
    constraints: "1–28 integers and a one-based rank within the array.",
    application: "Find a median or percentile without fully sorting all entries.",
    pitfall: "Compare the pivot’s zero-based position to k − 1.",
    pseudocode: ["Convert the rank to a zero-based position.", "Partition, then keep only the range containing that position."],
    read(raw) {
      const input = fields(raw, ["array", "k"]), array = numbers(input.array, 28, -100, 100, 1);
      return { array, rank: integer(input.k, 1, array.length, "Rank") - 1 };
    },
    run({ array, rank }, show) {
      const list = [...array];
      let low = 0, high = list.length - 1;
      show(1, table("Working array", [list]), "Only the target position must be fixed.", { rank });
      while (low < high) {
        const pivot = partition(list, low, high, (i, j, why) => show(2, table("Working array", [list], [0, i], [[0, j]]), why, { low, high, rank }));
        if (pivot === rank) break;
        if (pivot < rank) low = pivot + 1;
        else high = pivot - 1;
      }
      return list[rank];
    },
  }),
];

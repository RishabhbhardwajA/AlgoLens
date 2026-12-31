import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson, table } from "./lesson";

function intervals(raw: unknown, allowPoint: boolean) {
  requireInput(Array.isArray(raw) && raw.length <= 32, "Enter up to 32 intervals.");
  return raw.map((item) => {
    const [start, end] = numbers(item, 2, -100, 100, 2);
    requireInput(allowPoint ? start <= end : start < end, "Interval endpoints are out of order.");
    return { start, end };
  });
}

function intervalGreedy(arrows: boolean) {
  return lesson({
    id: arrows ? "minimum-arrows" : "activity-selection", example: arrows ? [[10, 16], [2, 8], [1, 6], [7, 12]] : [[1, 3], [2, 4], [3, 5], [0, 6], [5, 7]],
    output: arrows ? 2 : 3, constraints: "Up to 32 intervals with integer endpoints.",
    application: arrows ? "Cover physical targets along a line with the fewest fixed positions." : "Schedule as many activities as possible on one resource.",
    pitfall: arrows ? "Intervals are closed, so an arrow at a shared endpoint covers both." : "An activity starting at the previous finish is compatible.",
    pseudocode: ["Sort intervals by their right endpoints.",
      arrows ? "Place an arrow at the first uncovered right endpoint." : "Accept the next interval if its start reaches the previous finish."],
    read: (raw) => intervals(raw, arrows),
    run(input, show) {
      const sorted = [...input].sort((a, b) => a.end - b.end);
      const chosen = sorted.map(() => false), data = sorted.map(({ start, end }) => `[${start}, ${end}]`);
      let count = 0, end = -Infinity;
      show(1, table("Intervals sorted by finish", [data, chosen]), "The earliest finish leaves the greatest room for later decisions.");
      for (const [i, interval] of sorted.entries()) {
        const take = arrows ? interval.start > end : interval.start >= end;
        if (take) { end = interval.end; count++; chosen[i] = true; }
        show(2, table("Intervals sorted by finish", [data, chosen], [1, i], [], { rowLabels: ["Interval", "Chosen"] }),
          take ? "Commit the current right endpoint." : "The current right endpoint makes another choice unnecessary or incompatible.", { end, count });
      }
      return count;
    },
  });
}

function jump(minimum: boolean) {
  return lesson({
    id: minimum ? "jump-game-ii" : "jump-game", example: [2, 3, 1, 1, 4], output: minimum ? 2 : true,
    constraints: "1–48 nonnegative jump limits through 100. The minimum-jump lesson returns −1 if unreachable.",
    application: "Plan reachability with bounded forward movement.",
    pitfall: "A position past the current frontier cannot contribute its jump.",
    pseudocode: ["Seed the frontier at index zero.", "Inspect each reachable index and update the furthest destination.",
      "For minimum jumps, spend a jump only after scanning a complete frontier."],
    read: (raw) => numbers(raw, 48, 0, 100, 1),
    run(values, show) {
      let furthest = 0, boundary = 0, jumps = 0;
      show(1, table("Jump limits", [values], [0, 0]), "The starting position is already reachable.");
      for (let i = 0; i < values.length - 1 && i <= furthest; i++) {
        furthest = Math.max(furthest, i + values[i]);
        show(2, table("Jump limits", [values], [0, i]), "Only reachable positions can extend the frontier.", { furthest, boundary });
        if (minimum && i === boundary) {
          if (furthest === boundary) return -1;
          boundary = furthest;
          jumps++;
          show(3, table("Jump limits", [values], [0, i]), "One jump extends the fully scanned frontier.", { boundary, jumps });
        }
        if ((minimum ? boundary : furthest) >= values.length - 1) return minimum ? jumps : true;
      }
      return minimum ? values.length === 1 ? 0 : -1 : furthest >= values.length - 1;
    },
  });
}

export const greedyLessons = [
  intervalGreedy(false), intervalGreedy(true), jump(false), jump(true),
  lesson({
    id: "fractional-knapsack", example: { weights: [10, 20, 30], values: [60, 100, 120], capacity: 50 }, output: 240,
    constraints: "Up to 32 positive integer weights and nonnegative values. Capacity 0–1000.",
    application: "Choose divisible goods to maximize value per unit capacity.",
    pitfall: "The density argument requires divisible items and does not apply to 0/1 knapsack.",
    pseudocode: ["Sort the items by decreasing value divided by weight.", "Take as much as possible from the highest remaining density."],
    read(raw) {
      const input = fields(raw, ["weights", "values", "capacity"]);
      const weights = numbers(input.weights, 32, 1, 100), values = numbers(input.values, 32, 0, 1000);
      requireInput(values.length === weights.length, "Each weight needs a value.");
      return { items: weights.map((weight, i) => ({ weight, value: values[i] })), capacity: integer(input.capacity, 0, 1000, "Capacity") };
    },
    run({ items, capacity }, show) {
      items.sort((a, b) => b.value * a.weight - a.value * b.weight);
      const taken = items.map(() => 0);
      const state = (i?: number) => table("Items by decreasing density", [items.map((a) => a.weight), items.map((a) => a.value), taken],
        i === undefined ? undefined : [2, i], [], { rowLabels: ["Weight", "Value", "Weight taken"] });
      show(1, state(), "If two choices compete for capacity, the higher density yields at least as much value.");
      let result = 0;
      for (let i = 0; i < items.length && capacity > 0; i++) {
        const item = items[i];
        taken[i] = Math.min(capacity, item.weight);
        capacity -= taken[i]; result += taken[i] * item.value / item.weight;
        show(2, state(i), "Allocate the remaining capacity to the next item.", { capacity, result });
      }
      return result;
    },
  }),
  lesson({
    id: "job-sequencing", example: [[2, 100], [1, 19], [2, 27], [1, 25], [3, 15]],
    output: { profit: 142, schedule: [2, 0, 4] }, constraints: "Up to 32 [deadline, profit] pairs for unit-duration jobs.",
    application: "Reserve profitable jobs on a processor before their deadlines.",
    pitfall: "Take the latest free slot to leave earlier slots open for tighter deadlines.",
    pseudocode: ["Order jobs by decreasing profit.", "Place each profitable job in the latest free slot before its deadline."],
    read(raw) {
      requireInput(Array.isArray(raw) && raw.length <= 32, "Enter up to 32 jobs.");
      return raw.map((item, id) => {
        const [deadline, profit] = numbers(item, 2, 0, 100, 2);
        requireInput(deadline >= 1 && deadline <= 32, "Deadlines must be between 1 and 32.");
        return { id, deadline, profit };
      });
    },
    run(jobs, show) {
      const schedule: (number | null)[] = Array(Math.max(0, ...jobs.map((job) => job.deadline))).fill(null);
      let profit = 0;
      show(1, table("Time slots", [schedule]), "Consider the jobs with the highest payoff first.");
      for (const job of [...jobs].sort((a, b) => b.profit - a.profit)) {
        let slot = job.deadline - 1;
        while (slot >= 0 && schedule[slot] !== null) slot--;
        if (slot >= 0 && job.profit > 0) { schedule[slot] = job.id; profit += job.profit; }
        show(2, table("Time slots", [schedule], slot >= 0 ? [0, slot] : undefined),
          slot >= 0 ? "Use the latest available slot if this job adds profit." : "No legal time slot remains.", { job, profit });
      }
      return { profit, schedule };
    },
  }),
  lesson({
    id: "gas-station", example: { gas: [1, 2, 3, 4, 5], cost: [3, 4, 5, 1, 2] }, output: 3,
    constraints: "Two equally sized arrays of 1–48 nonnegative integers.",
    application: "Find a feasible starting point on a closed delivery route.",
    pitfall: "Local resets choose a candidate start, but only the total balance establishes feasibility.",
    pseudocode: ["Track total and current fuel balances.", "After a deficit, move the candidate start past this failed segment."],
    read(raw) {
      const input = fields(raw, ["gas", "cost"]), gas = numbers(input.gas, 48, 0, 100, 1), cost = numbers(input.cost, 48, 0, 100, 1);
      requireInput(gas.length === cost.length, "Gas and cost need the same length.");
      return { gas, cost };
    },
    run({ gas, cost }, show) {
      let total = 0, tank = 0, start = 0;
      for (let i = 0; i < gas.length; i++) {
        total += gas[i] - cost[i]; tank += gas[i] - cost[i];
        const deficit = tank < 0;
        if (deficit) { start = i + 1; tank = 0; }
        show(deficit ? 2 : 1, table("Circular route", [gas, cost], [0, i], [[1, i]], { rowLabels: ["Gas", "Cost"] }),
          deficit ? "No station in the failed segment can serve as the start." : "This segment is still feasible.", { tank, total, start });
      }
      return total < 0 ? -1 : start;
    },
  }),
  lesson({
    id: "minimum-platforms", example: [[900, 910], [940, 1200], [950, 1120], [1100, 1130]], output: 3,
    constraints: "Up to 32 [arrival, departure] pairs with integer timestamps from 0 to 1440.",
    application: "Size shared facilities for peak overlap.",
    pitfall: "This lesson counts a same-time arrival before a departure.",
    pseudocode: ["Sort arrival and departure events by time, with arrivals first on ties.", "Track the highest occupancy reached."],
    read(raw) {
      requireInput(Array.isArray(raw) && raw.length <= 32, "Enter up to 32 trains.");
      return raw.map((pair) => {
        const [start, end] = numbers(pair, 2, 0, 1440, 2);
        requireInput(start <= end, "A departure cannot precede its arrival.");
        return { start, end };
      });
    },
    run(input, show) {
      const events = input.flatMap(({ start, end }) => [{ time: start, delta: 1 }, { time: end, delta: -1 }])
        .sort((a, b) => a.time - b.time || b.delta - a.delta);
      let active = 0, peak = 0;
      const occupancy: (number | null)[] = events.map(() => null);
      show(1, table("Platform occupancy", [occupancy]), "The ordered event list defines every occupancy change.");
      for (const [i, event] of events.entries()) {
        active += event.delta; peak = Math.max(peak, active); occupancy[i] = active;
        show(2, table("Platform occupancy", [occupancy], [0, i]), "Arrival adds one occupied platform and departure releases one.", { ...event, peak });
      }
      return peak;
    },
  }),
  lesson({
    id: "candy-distribution", example: [1, 0, 2], output: 5, constraints: "Up to 48 integer ratings.",
    application: "Assign minimal resource levels under local ordering constraints.",
    pitfall: "Enforcing only one neighbor direction misses decreasing runs.",
    pseudocode: ["Enforce the rule for rising ratings from left to right.", "Enforce the right neighbor rule without undoing the left constraint."],
    read: (raw) => numbers(raw, 48),
    run(ratings, show) {
      const candy = ratings.map(() => 1);
      for (let i = 0; i < ratings.length; i++) {
        if (i && ratings[i] > ratings[i - 1]) candy[i] = candy[i - 1] + 1;
        show(1, table("Candy assignment", [ratings, candy], [1, i], i ? [[1, i - 1]] : []), "Meet the left neighbor constraint.");
      }
      for (let i = ratings.length - 2; i >= 0; i--) {
        if (ratings[i] > ratings[i + 1]) candy[i] = Math.max(candy[i], candy[i + 1] + 1);
        show(2, table("Candy assignment", [ratings, candy], [1, i], [[1, i + 1]]), "Keep the larger of the two neighbor requirements.");
      }
      return candy.reduce((sum, amount) => sum + amount, 0);
    },
  }),
];

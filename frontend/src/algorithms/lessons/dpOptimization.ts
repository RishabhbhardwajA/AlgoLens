import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson, table } from "./lesson";

const travelingSalesman = lesson({
  id: "traveling-salesman-bitmask", example: [[0, 10, 15, 20], [10, 0, 35, 25], [15, 35, 0, 30], [20, 25, 30, 0]],
  output: { cost: 80, route: [0, 2, 3, 1, 0] },
  constraints: "A complete directed cost matrix for 2–6 vertices. Costs are 0–100 and the diagonal is zero.",
  application: "Find an optimal small routing cycle while tracking visited subsets.",
  pitfall: "The cheapest path that visits all vertices must still pay to return to the origin.",
  pseudocode: ["Seed vertex zero as the only visited vertex.", "Relax the cost of appending an unvisited vertex to the current set and endpoint.", "Choose the cheapest return edge and read the parent chain."],
  read(raw) {
    requireInput(Array.isArray(raw) && raw.length >= 2 && raw.length <= 6, "Enter 2–6 matrix rows.");
    const cost = raw.map((row) => numbers(row, raw.length, 0, 100, raw.length));
    requireInput(cost.every((row, i) => row[i] === 0), "The matrix diagonal must contain zeros.");
    return cost;
  },
  run(cost, show) {
    const n = cost.length;
    const states = 1 << n;
    const dp = Array.from({ length: states }, () => Array<number | null>(n).fill(null));
    const parents = Array.from({ length: states }, () => Array<number>(n).fill(-1));
    const labels = Array.from({ length: states }, (_, mask) => mask.toString(2).padStart(n, "0"));
    const view = (active: [number, number], dependencies?: [number, number][]) =>
      table("Visited bitmask and endpoint", dp, active, dependencies, { rowLabels: labels });
    dp[1][0] = 0;
    show(1, view([1, 0]), "Seed the starting vertex with no travel cost.");
    for (let mask = 1; mask < states; mask += 2) {
      for (let vertex = 0; vertex < n; vertex++) {
        const existing = dp[mask][vertex];
        if (existing === null) continue;
        for (let next = 1; next < n; next++) {
          if (mask & (1 << next)) continue;
          const expanded = mask | (1 << next);
          const sum = existing + cost[vertex][next];
          if (sum >= (dp[expanded][next] ?? Infinity)) continue;
          dp[expanded][next] = sum;
          parents[expanded][next] = vertex;
          show(2, view([expanded, next], [[mask, vertex]]), "Append an unvisited vertex when it lowers the destination state.", { addedCost: cost[vertex][next] });
        }
      }
    }
    const full = states - 1;
    let final = 1;
    for (let vertex = 2; vertex < n; vertex++) {
      if (dp[full][vertex]! + cost[vertex][0] < dp[full][final]! + cost[final][0]) final = vertex;
    }
    const minimum = dp[full][final]! + cost[final][0];
    const route = [0];
    for (let mask = full, vertex = final; vertex !== 0;) {
      route.push(vertex);
      const parent = parents[mask][vertex];
      mask ^= 1 << vertex;
      vertex = parent;
    }
    route.push(0);
    route.reverse();
    show(3, view([full, final]), "Follow stored predecessor choices and append the return to vertex zero.", { route, cost: minimum });
    return { cost: minimum, route };
  },
});

const digitSum = lesson({
  id: "digit-dp", example: { limit: 25, sum: 4 }, output: 3,
  constraints: "Upper bound 0–999,999 and digit sum 0–54. Count integers in [0, limit], including zero.",
  application: "Count integers satisfying digit constraints without enumerating each integer.",
  pitfall: "Preserve whether the current prefix equals the limit. Leading zeroes represent the same padded integer.",
  pseudocode: ["Seed the empty prefix as equal to the bound with sum zero.", "Extend smaller and equal prefixes using their legal next digits."],
  read(raw) {
    const input = fields(raw, ["limit", "sum"]);
    return { limit: integer(input.limit, 0, 999999, "Upper bound"), sum: integer(input.sum, 0, 54, "Digit sum") };
  },
  run({ limit, sum }, show) {
    const digits = Array.from(String(limit), Number);
    const rows = () => [Array<number>(sum + 1).fill(0), Array<number>(sum + 1).fill(0)];
    let previous = rows();
    previous[1][0] = 1;
    show(1, table("Prefix counts by digit sum", previous, [1, 0]), "The empty prefix is equal to the bound.");
    for (let i = 0; i < digits.length; i++) {
      const current = rows();
      for (let tight = 0; tight <= 1; tight++) {
        const highest = tight ? digits[i] : 9;
        for (let partial = 0; partial <= sum; partial++) {
          if (!previous[tight][partial]) continue;
          for (let digit = 0; digit <= highest && partial + digit <= sum; digit++) {
            const nextTight = Number(tight === 1 && digit === highest);
            current[nextTight][partial + digit] += previous[tight][partial];
          }
          show(2, table("Previous and current prefix counts", [...previous, ...current], [tight, partial],
            undefined, { rowLabels: ["Previous smaller", "Previous equal", "Current smaller", "Current equal"] }),
            "Distribute this prefix count among legal next digits.", { position: i, highest });
        }
      }
      previous = current;
    }
    return previous[0][sum] + previous[1][sum];
  },
});

type StockMode = "stock-single-transaction" | "stock-unlimited-transactions" | "stock-two-transactions" | "stock-transaction-fee" | "stock-cooldown";
function stock(id: StockMode) {
  const feeMode = id === "stock-transaction-fee";
  const limited = id === "stock-single-transaction" || id === "stock-two-transactions";
  const cooldown = id === "stock-cooldown";
  const slots = id === "stock-two-transactions" ? 2 : 1;
  return lesson({
    id, example: feeMode ? { prices: [1, 3, 2, 8, 4, 9], fee: 2 }
      : cooldown ? [1, 2, 3, 0, 2] : [3, 3, 5, 0, 0, 3, 1, 4],
    output: feeMode ? 8 : cooldown ? 3 : id === "stock-single-transaction" ? 4 : limited ? 6 : 8,
    constraints: "Up to 36 integer prices from 0–100. Fee, when supplied, is from 0–100. Hold at most one share.",
    application: "Compare scheduling decisions under a transaction restriction.",
    pitfall: "Derive each day only from completed prior days. Apply the lesson’s transaction rule to the appropriate transition.",
    pseudocode: ["Seed a zero-profit state before the first day.", "Compare resting, buying, and selling under the lesson’s restriction."],
    read(raw) {
      const input = feeMode ? fields(raw, ["prices", "fee"]) : null;
      return { prices: numbers(input ? input.prices : raw, 36, 0), fee: input ? integer(input.fee, 0, 100, "Fee") : 0 };
    },
    run({ prices, fee }, show) {
      const rows: Array<Array<number | null>> = [];
      let holding = Array<number>(slots + 1).fill(-Infinity);
      let cash = [0, ...Array<number>(slots).fill(-Infinity)];
      let buyable = cash;
      const labels = limited
        ? [...Array.from({ length: slots + 1 }, (_, i) => `Cash after ${i} sales`),
          ...Array.from({ length: slots + 1 }, (_, i) => `Holding after ${i} sales`)]
        : ["Cash", "Holding"];
      const snapshot = () => (limited ? [...cash, ...holding] : [cash[0], holding[0]])
        .map((value) => Number.isFinite(value) ? value : null);
      rows.push(snapshot());
      show(1, table("Daily profit states", rows, undefined, undefined, { columnLabels: labels }), "Begin with zero profit and no share.");
      prices.forEach((price, index) => {
        const priorCash = cash;
        if (limited) {
          cash = cash.map((value, sold) => sold === 0 ? value : Math.max(value, holding[sold - 1] + price));
          holding = holding.map((value, sold) => sold === slots ? value : Math.max(value, priorCash[sold] - price));
        } else {
          cash = [Math.max(cash[0], holding[0] + price - fee)];
          holding = [Math.max(holding[0], (cooldown ? buyable : priorCash)[0] - price)];
          buyable = priorCash;
        }
        rows.push(snapshot());
        show(2, table("Daily profit states", rows, [index + 1, 0], [[index, 0]], { columnLabels: labels }),
          "Compare the prior holding and cash states under the transaction rule.", { price, fee });
      });
      return Math.max(...cash);
    },
  });
}

export const optimizationDpLessons = [
  travelingSalesman, digitSum, stock("stock-single-transaction"), stock("stock-unlimited-transactions"),
  stock("stock-two-transactions"), stock("stock-transaction-fee"), stock("stock-cooldown"),
];

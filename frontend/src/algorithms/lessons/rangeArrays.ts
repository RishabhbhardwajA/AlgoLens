import { fields, integer, numbers, requireInput } from "./inputs";
import { lesson, table } from "./lesson";

function ranges(raw: unknown, length: number, update = false) {
  requireInput(Array.isArray(raw) && raw.length <= 16, "Enter at most 16 ranges.");
  return raw.map((item) => {
    requireInput(Array.isArray(item) && item.length === (update ? 3 : 2), "Enter [left, right] or [left, right, delta] as directed.");
    const left = integer(item[0], 0, length - 1, "Left endpoint");
    const right = integer(item[1], left, length - 1, "Right endpoint");
    return [left, right, update ? integer(item[2], -100, 100, "Delta") : 0] as const;
  });
}

const windowMaximum = lesson({
  id: "sliding-window-maximum", example: { values: [1, 3, -1, -3, 5, 3, 6, 7], k: 3 }, output: [3, 3, 5, 5, 6, 7],
  constraints: "1–32 integers. The window size must fit the array.", application: "Summarize rolling sensor readings.", pitfall: "Discard expired indices before reading the maximum.",
  pseudocode: ["Expire indices and remove dominated candidates from the deque.", "Append the current index and report the front for a full window."],
  read(raw) {
    const input = fields(raw, ["values", "k"]);
    const values = numbers(input.values, 32, -100, 100, 1);
    return { values, k: integer(input.k, 1, values.length, "Window size") };
  },
  run({ values, k }, show) {
    const deque = new Array<number>(k);
    const result: number[] = [];
    let front = 0;
    let length = 0;
    values.forEach((value, index) => {
      if (length && deque[front] <= index - k) { front = (front + 1) % k; length--; }
      while (length && values[deque[(front + length - 1) % k]] <= value) length--;
      const display = () => Array.from({ length }, (_, offset) => deque[(front + offset) % k]);
      show(1, table("Candidate deque", [values, display()], [0, index]), "Expire old indices and remove candidates dominated by the current value.");
      deque[(front + length) % k] = index;
      length++;
      if (index >= k - 1) result.push(values[deque[front]]);
      show(2, table("Candidate deque", [values, display()], [0, index], [[0, deque[front]]]), "Append this index. The first candidate is the maximum of a full window.", { result });
    });
    return result;
  },
});

const nextGreater = lesson({
  id: "next-greater-element", example: [2, 1, 2, 4, 3], output: [4, 2, 4, null, null],
  constraints: "Up to 32 integers. Results use null when no greater value exists.", application: "Find the next higher measurement for each reading.", pitfall: "Equal values cannot resolve one another.",
  pseudocode: ["Resolve smaller pending values using the current value.", "Push the current index onto the pending stack."],
  read: (raw) => numbers(raw, 32),
  run(values, show) {
    const stack: number[] = [];
    const answer = values.map((): number | null => null);
    values.forEach((value, index) => {
      while (stack.length && values[stack[stack.length - 1]] < value) {
        const pending = stack.pop()!;
        answer[pending] = value;
        show(1, table("Values and next greater", [values, answer], [1, pending], [[0, index]]), "The current value is the first greater value for this pending index.", { stack });
      }
      stack.push(index);
      show(2, table("Values and next greater", [values, answer], [0, index]), "Push the current index to await a greater value.", { stack });
    });
    return answer;
  },
});

const rangeNames = ["values", "queries"];
function readQueries(raw: unknown, update = false) {
  const name = update ? "updates" : "queries";
  const input = fields(raw, update ? ["values", name] : rangeNames);
  const values = numbers(input.values, 32, -100, 100, 1);
  return { values, queries: ranges(input[name], values.length, update) };
}

function rangeLesson(id: "prefix-sum-queries" | "difference-array" | "sparse-table") {
  const update = id === "difference-array";
  const sparse = id === "sparse-table";
  return lesson({
    id, example: update ? { values: [1, 2, 3, 4, 5], updates: [[1, 3, 2], [0, 1, -1]] } : { values: [1, 3, 5, 7], queries: [[0, 2], [1, 3]] },
    output: update ? [0, 3, 5, 6, 5] : sparse ? [1, 3] : [9, 15],
    constraints: "1–32 integers and at most 16 zero-based inclusive ranges.",
    application: update ? "Apply many contiguous adjustments to a ledger." : sparse ? "Look up the minimum in a static interval." : "Total amounts over date ranges.",
    pitfall: update ? "Cancel each update just after its right endpoint." : sparse ? "The overlapping blocks work because taking a minimum is idempotent." : "Subtract the prefix immediately before the range.",
    pseudocode: update ? ["Add each delta at left and subtract just after right.", "Accumulate the differences into the original values."] : sparse ? ["Merge adjacent blocks to build power-of-two minima.", "Cover a requested range with two minimum blocks."] : ["Maintain the inclusive running total with an initial zero.", "Subtract the two prefix boundaries."],
    read: (raw) => readQueries(raw, update),
    run({ values, queries }, show) {
      if (update) {
        const delta = new Array<number>(values.length + 1).fill(0);
        queries.forEach(([left, right, amount]) => {
          delta[left] += amount;
          delta[right + 1] -= amount;
          show(1, table("Difference array", [delta], [0, left], [[0, right + 1]]), "Record both boundaries of this update.");
        });
        const result: number[] = [];
        let running = 0;
        values.forEach((value, index) => {
          running += delta[index];
          result.push(value + running);
          show(2, table("Differences and updated values", [delta, result], [1, index]), "Apply the sum of all currently active updates.");
        });
        return result;
      }
      if (sparse) {
        const levels: number[][] = [values];
        for (let half = 1; 2 * half <= values.length; half *= 2) {
          const previous = levels[levels.length - 1];
          const row: number[] = [];
          levels.push(row);
          for (let i = 0; i + 2 * half <= values.length; i++) {
            row.push(Math.min(previous[i], previous[i + half]));
            show(1, table("Block minima by power", levels, [levels.length - 1, i], [[levels.length - 2, i], [levels.length - 2, i + half]]), "Combine two adjacent half-blocks.");
          }
        }
        return queries.map(([left, right]) => {
          const power = Math.floor(Math.log2(right - left + 1));
          const endBlock = right - 2 ** power + 1;
          const result = Math.min(levels[power][left], levels[power][endBlock]);
          show(2, table("The two covering blocks", levels, [power, left], [[power, endBlock]]), "Combine the minima of the two blocks covering the range.", { left, right, result });
          return result;
        });
      }
      const prefix = [0];
      values.forEach((value, index) => {
        prefix.push(prefix[index] + value);
        show(1, table("Prefix sums", [prefix], [0, index + 1], [[0, index]]), "Extend the prefix by the next value.");
      });
      return queries.map(([left, right]) => {
        const result = prefix[right + 1] - prefix[left];
        show(2, table("Prefix sum boundaries", [prefix], [0, right + 1], [[0, left]]), "Subtract the prefix outside the requested interval.", { left, right, result });
        return result;
      });
    },
  });
}

export const rangeArrayLessons = [windowMaximum, nextGreater, rangeLesson("prefix-sum-queries"), rangeLesson("difference-array"), rangeLesson("sparse-table")];

import { lesson, table } from "./lesson";
import { numbers, requireInput } from "./inputs";

type Change = (index: number, other: number, message: string) => void;

export function partition(list: number[], low: number, high: number, change: Change): number {
  const pivot = list[high];
  let store = low;
  for (let i = low; i < high; i++) {
    if (list[i] > pivot) continue;
    [list[store], list[i]] = [list[i], list[store]];
    change(store++, i, "Place a value at or below the pivot in the left partition.");
  }
  [list[store], list[high]] = [list[high], list[store]];
  change(store, high, "Place the pivot between the two partitions.");
  return store;
}

export function siftDown(list: number[], index: number, end: number, preferred: (a: number, b: number) => boolean, change: Change): void {
  while (index * 2 + 1 < end) {
    const left = index * 2 + 1, right = left + 1;
    const best = right < end && preferred(list[right], list[left]) ? right : left;
    if (!preferred(list[best], list[index])) break;
    [list[best], list[index]] = [list[index], list[best]];
    change(best, index, "Exchange the root with the preferred child to restore heap order.");
    index = best;
  }
}

const modes = ["selection", "quick", "heap", "counting", "radix", "bucket", "shell"] as const;
export const sortingLessons = modes.map((mode) => lesson({
  id: `${mode}-sort`,
  example: mode === "bucket" ? [0.42, 0.25, 0.25, 0.01, 1] : mode === "radix" ? [170, 45, 75, 90, 2, 24, 2] : [4, -2, 2, 0, -2],
  output: mode === "bucket" ? [0.01, 0.25, 0.25, 0.42, 1] : mode === "radix" ? [2, 2, 24, 45, 75, 90, 170] : [-2, -2, 0, 2, 4],
  constraints: mode === "bucket" ? "0–28 finite numbers in [0, 1]." : mode === "radix"
    ? "0–28 nonnegative integers through 999." : "0–28 integers from −100 to 100.",
  application: "Order records to support rank queries, grouping or subsequent scans.",
  pitfall: ({
    selection: "Restrict each minimum search to the remaining unsorted suffix.",
    quick: "Exclude the pivot from the subsequent ranges.",
    heap: "Exclude the sorted suffix from heap operations.",
    counting: "Offset negative values by the smallest value.",
    radix: "Each pass must preserve order within a digit bucket.",
    bucket: "The value 1 belongs to the last bucket rather than an out-of-range bucket.",
    shell: "The last gap must be one.",
  })[mode],
  pseudocode: [
    "Read the input into the working array.",
    ({
      selection: "Select the smallest value from the unsorted suffix, then exchange it into position.",
      quick: "Partition the active range around a pivot and process both resulting ranges.",
      heap: "Maintain the max heap while moving each maximum to the start of the sorted suffix.",
      counting: "Count each integer at its offset, then emit its occurrences in order.",
      radix: "Group values by the current digit, then concatenate digit buckets in their existing order.",
      bucket: "Distribute values into ordered ranges, sort each bucket, then concatenate.",
      shell: "Run a gapped insertion pass and reduce the gap.",
    })[mode],
  ],
  read(raw) {
    if (mode !== "bucket") return numbers(raw, 28, mode === "radix" ? 0 : -100, mode === "radix" ? 999 : 100);
    requireInput(Array.isArray(raw) && raw.length <= 28 && raw.every((value) =>
      typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1), "Enter up to 28 finite numbers from 0 to 1.");
    return raw as number[];
  },
  run(list, show) {
    const values = [...list];
    show(1, table("Working array", [values]), "Start from the input order.");
    const change: Change = (index, other, message) => show(2, table("Working array", [values], [0, index], [[0, other]]), message, { index, other });
    if (mode === "selection") {
      for (let i = 0; i < values.length - 1; i++) {
        let min = i;
        for (let j = i + 1; j < values.length; j++) if (values[j] < values[min]) min = j;
        [values[i], values[min]] = [values[min], values[i]];
        change(i, min, "The smallest remaining value is now fixed.");
      }
    } else if (mode === "quick") {
      function sort(low: number, high: number) {
        while (low < high) {
          const pivot = partition(values, low, high, change);
          if (pivot - low < high - pivot) { sort(low, pivot - 1); low = pivot + 1; }
          else { sort(pivot + 1, high); high = pivot - 1; }
        }
      }
      sort(0, values.length - 1);
    } else if (mode === "heap") {
      const largest = (a: number, b: number) => a > b;
      for (let i = Math.floor(values.length / 2) - 1; i >= 0; i--) siftDown(values, i, values.length, largest, change);
      for (let end = values.length - 1; end > 0; end--) {
        [values[0], values[end]] = [values[end], values[0]];
        change(end, 0, "Move the current maximum into the sorted suffix.");
        siftDown(values, 0, end, largest, change);
      }
    } else if (mode === "counting") {
      if (!values.length) return values;
      const base = Math.min(...values), bins: number[] = Array(Math.max(...values) - base + 1).fill(0);
      for (const value of values) {
        bins[value - base]++;
        show(2, table("Counts by value offset", [bins], [0, value - base]), "Increment the occurrence count for this value.", { base, value });
      }
      let out = 0;
      for (const [i, count] of bins.entries()) for (let j = 0; j < count; j++) {
        values[out] = base + i;
        change(out++, out - 1, "Emit this value according to its occurrence count.");
      }
    } else if (mode === "radix") {
      const max = Math.max(0, ...values);
      for (let power = 1; power <= max; power *= 10) {
        const bins: number[][] = Array.from({ length: 10 }, () => []);
        for (const value of values) {
          const digit = Math.floor(value / power) % 10;
          bins[digit].push(value);
          show(2, table("Digit buckets", bins, [digit, bins[digit].length - 1]), "Appending keeps the previous order within this digit.", { power, digit });
        }
        values.splice(0, values.length, ...bins.flat());
        show(2, table("Digit pass result", [values]), "Concatenate buckets from digit zero to digit nine.", { power });
      }
    } else if (mode === "bucket") {
      const count = Math.max(1, values.length);
      const bins: number[][] = Array.from({ length: count }, () => []);
      for (const value of values) {
        const index = Math.min(count - 1, Math.floor(value * count));
        bins[index].push(value);
        show(2, table("Buckets by value range", bins, [index, bins[index].length - 1]), "The bucket index is monotonic in value.");
      }
      for (let i = 0; i < bins.length; i++) {
        const bin = bins[i];
        for (let j = 1; j < bin.length; j++) {
          let k = j;
          while (k && bin[k - 1] > bin[k]) {
            [bin[k], bin[k - 1]] = [bin[k - 1], bin[k]];
            show(2, table("Buckets by value range", bins, [i, --k]), "Sort this bucket by inserting its next value.");
          }
        }
      }
      values.splice(0, values.length, ...bins.flat());
      show(2, table("Sorted output", [values]), "Concatenating the sorted ranges gives the global order.");
    } else {
      for (let gap = Math.floor(values.length / 2); gap > 0; gap = Math.floor(gap / 2)) {
        for (let i = gap; i < values.length; i++) {
          for (let j = i; j >= gap && values[j - gap] > values[j]; j -= gap) {
            [values[j], values[j - gap]] = [values[j - gap], values[j]];
            change(j - gap, j, `Swap out-of-order values ${gap} positions apart.`);
          }
        }
      }
    }
    return values;
  },
}));

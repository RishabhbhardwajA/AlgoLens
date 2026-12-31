import { fields, integer, matrix, numbers, requireInput } from "./inputs";
import { lesson, table } from "./lesson";
import type { TraceCoordinate } from "@/engine/executionTypes";

type GridMode = "paths" | "obstacles" | "minimum" | "triangle" | "dungeon" | "falling" | "square" | "count";
function gridLesson(id: string, mode: GridMode, example: unknown, output: number) {
  return lesson({
    id, example, output,
    constraints: mode === "paths" ? "Rows and columns from 1 to 12."
      : mode === "triangle" ? "1–12 rows of increasing width, with integer entries from −100 to 100."
        : "A rectangular grid with dimensions from 1 to 12. Obstacles and square cells use 0 or 1.",
    application: "Model movement, resources, or occupied areas with dependencies between grid states.",
    pitfall: mode === "dungeon" ? "Health must stay positive at every step, so reason backward from the destination."
      : mode === "square" || mode === "count" ? "The smallest of three neighboring side lengths limits the new square."
        : "Boundary cells have fewer valid predecessors.",
    pseudocode: [mode === "dungeon" ? "Process the grid from the destination backwards." : "Process each cell after its dependencies.",
      "Compute the cell from its input value and the highlighted neighbors.",
      "Aggregate the completed boundary, destination, or square states."],
    read(raw) {
      if (mode === "paths") {
        const input = fields(raw, ["rows", "cols"]);
        const height = integer(input.rows, 1, 12, "Rows"), width = integer(input.cols, 1, 12, "Columns");
        return Array.from({ length: height }, () => Array<number>(width).fill(0));
      }
      if (mode === "triangle") {
        requireInput(Array.isArray(raw) && raw.length >= 1 && raw.length <= 12, "Enter 1–12 triangle rows.");
        return raw.map((row, i) => numbers(row, i + 1, -100, 100, i + 1));
      }
      const binary = mode === "obstacles" || mode === "square" || mode === "count";
      return matrix(raw, 12, binary || mode === "minimum" ? 0 : -100, binary ? 1 : 100);
    },
    run(grid, show) {
      const rows = grid.length, columns = grid[0].length;
      const dp: (number | null)[][] = grid.map((row) => row.map(() => null));
      const title = mode === "square" || mode === "count" ? "Square side length ending at each cell" : "Computed grid states";
      const reverse = mode === "dungeon" || mode === "triangle";
      const rowOrder = grid.map((_, i) => i);
      if (reverse) rowOrder.reverse();
      let best = 0, total = 0;
      show(1, table(title, dp), "Highlighted cells will be computed in dependency order.");
      for (const r of rowOrder) {
        const colOrder = grid[r].map((_, i) => i);
        if (mode === "dungeon") colOrder.reverse();
        for (const c of colOrder) {
          const value = grid[r][c];
          const dependencies: TraceCoordinate[] = [];
          let result: number;
          if (mode === "dungeon") {
            if (r + 1 < rows) dependencies.push([r + 1, c]);
            if (c + 1 < columns) dependencies.push([r, c + 1]);
            const next = Math.min(...(dependencies.length ? dependencies.map(([y, x]) => dp[y][x]!) : [1]));
            result = Math.max(1, next - value);
          } else if (mode === "triangle") {
            if (r + 1 < rows) dependencies.push([r + 1, c], [r + 1, c + 1]);
            result = value + (dependencies.length ? Math.min(...dependencies.map(([y, x]) => dp[y][x]!)) : 0);
          } else if (mode === "falling") {
            if (r > 0) for (let x = Math.max(0, c - 1); x <= Math.min(columns - 1, c + 1); x++) dependencies.push([r - 1, x]);
            result = value + (dependencies.length ? Math.max(...dependencies.map(([y, x]) => dp[y][x]!)) : 0);
          } else if (mode === "square" || mode === "count") {
            if (value && r && c) dependencies.push([r - 1, c], [r, c - 1], [r - 1, c - 1]);
            result = !value ? 0 : 1 + (dependencies.length ? Math.min(...dependencies.map(([y, x]) => dp[y][x]!)) : 0);
          } else {
            if (mode !== "obstacles" || value === 0) {
              if (r) dependencies.push([r - 1, c]);
              if (c) dependencies.push([r, c - 1]);
            }
            const previous = dependencies.map(([y, x]) => dp[y][x]!);
            result = mode === "minimum" ? value + (previous.length ? Math.min(...previous) : 0)
              : mode === "obstacles" && value ? 0 : (r || c ? previous.reduce((sum, n) => sum + n, 0) : 1);
          }
          dp[r][c] = result;
          best = Math.max(best, result); total += result;
          show(2, table(title, dp, [r, c], dependencies), `Cell (${r}, ${c}) combines its valid dependencies with input ${value}.`,
            { input: value, result, dependencies: dependencies.map(([y, x]) => dp[y][x]) });
        }
      }
      const result = mode === "square" ? best * best : mode === "count" ? total
        : mode === "triangle" || mode === "dungeon" ? dp[0][0]
          : mode === "falling" ? Math.max(...dp[rows - 1].map((value) => value!)) : dp[rows - 1][columns - 1];
      show(3, table(title, dp), "All grid states are available to compute the requested result.", { result });
      return result;
    },
  });
}

export const gridLessons = [
  gridLesson("unique-paths", "paths", { rows: 3, cols: 7 }, 28),
  gridLesson("unique-paths-ii", "obstacles", [[0, 0, 0], [0, 1, 0], [0, 0, 0]], 2),
  gridLesson("minimum-path-sum", "minimum", [[1, 3, 1], [1, 5, 1], [4, 2, 1]], 7),
  gridLesson("triangle-minimum-path-sum", "triangle", [[2], [3, 4], [6, 5, 7], [4, 1, 8, 3]], 11),
  gridLesson("dungeon-game", "dungeon", [[-2, -3, 3], [-5, -10, 1], [10, 30, -5]], 7),
  gridLesson("maximum-falling-path-sum", "falling", [[2, 1, 3], [6, 5, 4], [7, 8, 9]], 17),
  gridLesson("maximal-square", "square", [[1, 0, 1], [1, 1, 1], [0, 1, 1]], 4),
  gridLesson("count-square-submatrices", "count", [[1, 1], [1, 1]], 5),
  lesson({
    id: "cherry-pickup-ii", example: [[3, 1, 1], [2, 5, 1], [1, 5, 5], [2, 1, 1]], output: 24,
    constraints: "Grid up to 8 rows and 8 columns with nonnegative values through 100.",
    application: "Plan two coordinated collection routes.",
    pitfall: "A cell shared by both robots contributes its value only once.",
    pseudocode: ["Initialize the last row for every pair of robot columns.",
      "Work backward, choosing the best reachable pair of columns in the following row."],
    read: (raw) => matrix(raw, 8, 0, 100),
    run(grid, show) {
      const width = grid[0].length;
      const layers: (number | null)[][][] = grid.map(() => Array.from({ length: width }, () => Array(width).fill(null)));
      const title = "Robot 1 column × robot 2 column";
      for (let r = grid.length - 1; r >= 0; r--) {
        for (let first = 0; first < width; first++) {
          for (let second = 0; second < width; second++) {
            let best = 0;
            const neighbors: [number, number][] = [];
            if (r + 1 < grid.length) {
              for (let a = Math.max(0, first - 1); a <= Math.min(width - 1, first + 1); a++) {
                for (let b = Math.max(0, second - 1); b <= Math.min(width - 1, second + 1); b++) {
                  neighbors.push([a, b]); best = Math.max(best, layers[r + 1][a][b]!);
                }
              }
              show(2, table(`Next row ${r + 1} · ${title}`, layers[r + 1], undefined, neighbors),
                "Check the valid next column pairs.", { first, second, best });
            }
            const cherries = grid[r][first] + (first === second ? 0 : grid[r][second]);
            layers[r][first][second] = cherries + best;
            show(r + 1 === grid.length ? 1 : 2, table(`Row ${r} · ${title}`, layers[r], [first, second]),
              "Count each current cell once, then add the best continuation.", { cherries, best });
          }
        }
      }
      return layers[0][0][width - 1];
    },
  }),
];

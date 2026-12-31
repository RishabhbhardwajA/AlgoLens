import { fields, integer, matrix, requireInput } from "./inputs";
import { lesson, table } from "./lesson";
import type { TraceCoordinate } from "@/engine/executionTypes";

const orthogonal = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const diagonal = [...orthogonal, [1, 1], [1, -1], [-1, 1], [-1, -1]];

type GridOperation = "flood-fill" | "number-of-islands" | "rotting-oranges" | "shortest-path-binary-matrix";
function gridTraversal(id: GridOperation) {
  const flood = id === "flood-fill";
  const islands = id === "number-of-islands";
  const rotting = id === "rotting-oranges";
  const shortest = id === "shortest-path-binary-matrix";
  return lesson({
    id, example: flood ? { grid: [[1, 1, 1], [1, 1, 0], [1, 0, 1]], row: 1, column: 1, color: 2 }
      : islands ? [[1, 1, 0], [0, 0, 1], [1, 0, 1]] : rotting ? [[2, 1, 1], [1, 1, 0], [0, 1, 1]] : [[0, 1], [1, 0]],
    output: flood ? [[2, 2, 2], [2, 2, 0], [2, 0, 1]] : islands ? 3 : rotting ? 4 : 2,
    constraints: flood ? "A rectangular grid up to 10×10 with colors 0–9, zero-based row and column, and replacement color 0–9."
      : rotting ? "A rectangular grid up to 10×10. Use 0 for empty, 1 for fresh, and 2 for rotten."
        : shortest ? "A square binary grid up to 10×10. Zero cells are passable in eight directions." : "A rectangular binary grid up to 10×10. Land uses one and connectivity is orthogonal.",
    application: flood ? "Recolor a contiguous image area." : islands ? "Find connected regions in rasterized data."
      : rotting ? "Model simultaneous spread through neighboring sites." : "Find a shortest route through a small obstacle grid.",
    pitfall: "Mark a cell when enqueuing it so the frontier adds that cell only once.",
    pseudocode: ["Seed the queue with the correct starting cells.", "Dequeue a cell and enqueue each eligible unvisited neighbor.", "Read the reachability, component count, or elapsed layers."],
    read(raw) {
      const input = flood ? fields(raw, ["grid", "row", "column", "color"]) : null;
      const grid = matrix(input ? input.grid : raw, 10, 0, flood ? 9 : rotting ? 2 : 1);
      if (shortest) requireInput(grid.length === grid[0].length, "Enter a square grid.");
      return {
        grid, row: input ? integer(input.row, 0, grid.length - 1, "Row") : 0,
        column: input ? integer(input.column, 0, grid[0].length - 1, "Column") : 0,
        color: input ? integer(input.color, 0, 9, "Color") : 0,
      };
    },
    run({ grid, row, column, color }, show) {
      const distances = grid.map((line) => line.map((): number | null => null));
      const coordinates: TraceCoordinate[] = grid.flatMap((line, r) => line.map((_, c): TraceCoordinate => [r, c]));
      const initialColor = grid[row][column];
      let groups = 0;
      let minutes = 0;
      let fresh = rotting ? coordinates.filter(([r, c]) => grid[r][c] === 1).length : 0;
      let distance = -1;
      const target: TraceCoordinate = [grid.length - 1, grid[0].length - 1];
      if (flood && color === initialColor) return grid;
      if (shortest && (grid[0][0] || grid[target[0]][target[1]])) return -1;
      const traverse = (entries: TraceCoordinate[]) => {
        const queue: TraceCoordinate[] = [];
        const add = ([r, c]: TraceCoordinate, depth: number) => {
          distances[r][c] = depth;
          if (flood) grid[r][c] = color;
          if (rotting && depth > 0) { grid[r][c] = 2; fresh--; }
          queue.push([r, c]);
        };
        entries.forEach((cell) => add(cell, shortest ? 1 : 0));
        show(1, table("Grid frontier", grid), "Seed this search with all starting cells.", { queue, component: groups });
        for (let head = 0; head < queue.length; head++) {
          const [r, c] = queue[head];
          const depth = distances[r][c]!;
          if (shortest && r === target[0] && c === target[1]) { distance = depth; break; }
          minutes = Math.max(minutes, depth);
          const added: TraceCoordinate[] = [];
          for (const [dr, dc] of shortest ? diagonal : orthogonal) {
            const nextRow = r + dr;
            const nextColumn = c + dc;
            const value = grid[nextRow]?.[nextColumn];
            if (value === undefined || distances[nextRow][nextColumn] !== null) continue;
            if (flood ? value !== initialColor : shortest ? value !== 0 : value !== 1) continue;
            const cell: TraceCoordinate = [nextRow, nextColumn];
            add(cell, depth + 1);
            added.push(cell);
          }
          show(2, table("Grid frontier", grid, [r, c], added), "Dequeue the highlighted cell and mark every eligible neighbor as it joins the queue.",
            { depth, queue: queue.slice(head + 1), fresh });
        }
      };
      if (islands) {
        for (const [r, c] of coordinates) {
          if (grid[r][c] === 1 && distances[r][c] === null) {
            groups++;
            traverse([[r, c]]);
          }
        }
      } else {
        traverse(rotting ? coordinates.filter(([r, c]) => grid[r][c] === 2) : [[row, column]]);
      }
      const result = flood ? grid : islands ? groups : rotting ? fresh > 0 ? -1 : minutes : distance;
      show(3, table("Grid search result", shortest ? distances : grid), "The frontier traversal has determined the requested result.", { result });
      return result;
    },
  });
}

export const gridGraphLessons = [
  gridTraversal("flood-fill"), gridTraversal("number-of-islands"),
  gridTraversal("rotting-oranges"), gridTraversal("shortest-path-binary-matrix"),
];

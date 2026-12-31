import {
  type VisualizableAlgorithm,
  type VisualizationState,
  type GridCell,
  type ExecutionStep,
} from "@/engine/executionTypes";
import { resetStepCounter, step } from "@/engine/stepBuilder";

export interface GridInput {
  rows: number;
  cols: number;
  walls: [number, number][];
  start: [number, number];
  end: [number, number];
}

function isCell(value: unknown, rows: number, cols: number): value is [number, number] {
  return Array.isArray(value) && value.length === 2 &&
    Number.isInteger(value[0]) && Number.isInteger(value[1]) &&
    value[0] >= 0 && value[0] < rows && value[1] >= 0 && value[1] < cols;
}

function createGrid({ rows, cols, walls, start, end }: GridInput): GridCell[][] {
  const grid = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col): GridCell => ({
      row, col, type: "empty", state: "default",
    }))
  );
  for (const [row, col] of walls ?? []) grid[row][col].type = "wall";
  grid[start[0]][start[1]].type = "start";
  grid[end[0]][end[1]].type = "end";
  return grid;
}

const BFS_SOURCE = {
  typescript: [
    "function bfs(grid: number[][], start: [number, number], end: [number, number]) {",
    "  const rows = grid.length, cols = grid[0].length;",
    "  const queue = [start];",
    "  const visited = new Set([start.join(',')]);",
    "",
    "  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];",
    "",
    "  for (let head = 0; head < queue.length; head++) {",
    "    const [r, c] = queue[head];",
    "    if (r === end[0] && c === end[1]) return true;",
    "",
    "    for (const [dr, dc] of dirs) {",
    "      const nr = r+dr, nc = c+dc;",
    "      const key = nr+','+nc;",
    "      if (nr>=0 && nr<rows && nc>=0 && nc<cols)",
    "        if (grid[nr][nc]!==1 && !visited.has(key)) {",
    "          visited.add(key);",
    "          queue.push([nr, nc]);",
    "        }",
    "    }",
    "  }",
    "  return false;",
    "}",
  ].join("\n"),

  python: [
    "def bfs(grid, start, end):",
    "    rows, cols = len(grid), len(grid[0])",
    "    queue = collections.deque([start])",
    "    visited = set([start])",
    "    dirs = [(-1,0),(1,0),(0,-1),(0,1)]",
    "",
    "    while queue:",
    "        r, c = queue.popleft()",
    "        if r == end[0] and c == end[1]:",
    "            return True",
    "        for dr, dc in dirs:",
    "            nr, nc = r+dr, c+dc",
    "            if 0<=nr<rows and 0<=nc<cols:",
    "                if grid[nr][nc]!=1 and (nr,nc) not in visited:",
    "                    visited.add((nr,nc))",
    "                    queue.append((nr,nc))",
    "    return False",
  ].join("\n"),

  java: [
    "class Solution {",
    "    public boolean bfs(int[][] grid, int[] start, int[] end) {",
    "        int rows = grid.length, cols = grid[0].length;",
    "        Queue<int[]> q = new LinkedList<>();",
    "        boolean[][] vis = new boolean[rows][cols];",
    "        q.add(start); vis[start[0]][start[1]] = true;",
    "        int[][] dirs = {{-1,0},{1,0},{0,-1},{0,1}};",
    "        while (!q.isEmpty()) {",
    "            int[] c = q.poll();",
    "            if (c[0]==end[0] && c[1]==end[1]) return true;",
    "            for (int[] d : dirs) {",
    "                int nr=c[0]+d[0], nc=c[1]+d[1];",
    "                if (nr>=0&&nr<rows&&nc>=0&&nc<cols)",
    "                    if (grid[nr][nc]!=1&&!vis[nr][nc]) {",
    "                        vis[nr][nc]=true;",
    "                        q.add(new int[]{nr,nc});",
    "                    }",
    "            }",
    "        }",
    "        return false;",
    "    }",
    "}",
  ].join("\n"),

  cpp: [
    "class Solution {",
    "public:",
    "    bool bfs(vector<vector<int>>& grid, pair<int,int> s, pair<int,int> e) {",
    "        int R=grid.size(), C=grid[0].size();",
    "        queue<pair<int,int>> q;",
    "        vector<vector<bool>> vis(R, vector<bool>(C,false));",
    "        q.push(s); vis[s.first][s.second]=true;",
    "        vector<pair<int,int>> dirs={{-1,0},{1,0},{0,-1},{0,1}};",
    "        while(!q.empty()) {",
    "            auto [r,c]=q.front(); q.pop();",
    "            if(r==e.first&&c==e.second) return true;",
    "            for(auto [dr,dc]:dirs) {",
    "                int nr=r+dr, nc=c+dc;",
    "                if(nr>=0&&nr<R&&nc>=0&&nc<C)",
    "                    if(grid[nr][nc]!=1&&!vis[nr][nc]) {",
    "                        vis[nr][nc]=true; q.push({nr,nc});",
    "                    }",
    "            }",
    "        }",
    "        return false;",
    "    }",
    "};",
  ].join("\n"),
};

export const bfsGraph: VisualizableAlgorithm<GridInput> = {
  id: "bfs-graph",
  name: "BFS Pathfinding",
  category: "Graphs",
  difficulty: "Medium",
  description:
    "Find the shortest path in an unweighted grid using Breadth-First Search (BFS).",

  sourceCode: BFS_SOURCE,
  language: "typescript",
  tags: ["graph", "bfs", "shortest-path", "grid"],
  defaultInput: JSON.stringify({
    rows: 5,
    cols: 7,
    start: [0, 0],
    end: [4, 6],
    walls: [
      [0, 2],
      [1, 2],
      [2, 2],
      [2, 0],
      [3, 4],
      [4, 4],
      [2, 4],
      [2, 5],
    ],
  }),

  parseInput(raw: unknown): GridInput {
    if (typeof raw === "string") return JSON.parse(raw);
    return raw as GridInput;
  },

  validateInput(input: GridInput) {
    if (!input || !Number.isInteger(input.rows) || !Number.isInteger(input.cols) ||
        input.rows < 1 || input.cols < 1 || input.rows * input.cols > 400) {
      return { valid: false, error: "Use positive integer dimensions with at most 400 cells." };
    }
    const { rows, cols, start, end, walls } = input;
    if (!isCell(start, rows, cols) || !isCell(end, rows, cols)) {
      return { valid: false, error: "Start and end must be cells inside the grid." };
    }
    if (walls !== undefined && (!Array.isArray(walls) || walls.length > rows * cols ||
        walls.some((wall) => !isCell(wall, rows, cols) || String(wall) === String(start) || String(wall) === String(end)))) {
      return { valid: false, error: "Walls must be inside the grid and leave the endpoints open." };
    }
    return { valid: true };
  },

  initialVisualizationState(input: GridInput): VisualizationState {
    return { type: "grid", grid: createGrid(input) };
  },

  execute(input: GridInput): ExecutionStep[] {
    resetStepCounter();
    const steps: ExecutionStep[] = [];

    const grid = createGrid(input);

    const buildState = (
      current?: [number, number]
    ): VisualizationState => ({
      type: "grid",
      grid: grid.map((row) => row.map((cell) => ({ ...cell }))),
      current: current ? { row: current[0], col: current[1] } : undefined,
    });

    const queue: [number, number][] = [
      [input.start[0], input.start[1]],
    ];
    const visited = new Set<string>();
    visited.add(input.start[0] + "," + input.start[1]);

    const parent = new Map<string, string>();

    const dirs: [number, number][] = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    steps.push(
      step()
        .event({ type: "PUSH", stackName: "queue", value: input.start, line: 3 })
        .viz(buildState())
        .explain("Initialize BFS queue with the start node.")
        .line(3)
        .build()
    );

    let found = false;

    for (let head = 0; head < queue.length; head++) {
      const curr = queue[head];
      const [r, c] = curr;

      if (grid[r][c].type !== "start") {
        grid[r][c].state = "current";
      }

      steps.push(
        step()
          .event({ type: "POP", stackName: "queue", value: curr, line: 9 })
          .viz(buildState(curr))
          .explain(
            "Dequeue node (" + r + ", " + c + "). Checking if it's the target."
          )
          .line(9)
          .build()
      );

      if (r === input.end[0] && c === input.end[1]) {
        found = true;
        steps.push(
          step()
            .event({ type: "FOUND", target: curr, line: 10 })
            .viz(buildState(curr))
            .explain("Target found at (" + r + ", " + c + ")!")
            .line(10)
            .build()
        );
        break;
      }

      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        const key = nr + "," + nc;

        if (
          nr >= 0 &&
          nr < input.rows &&
          nc >= 0 &&
          nc < input.cols
        ) {
          if (grid[nr][nc].type !== "wall" && !visited.has(key)) {
            visited.add(key);
            parent.set(key, r + "," + c);
            queue.push([nr, nc]);

            if (grid[nr][nc].type !== "end") {
              grid[nr][nc].state = "exploring";
            }

            steps.push(
              step()
                .event({ type: "PUSH", stackName: "queue", value: [nr, nc], line: 18 })
                .viz(buildState(curr))
                .explain(
                  "Neighbor (" +
                    nr +
                    ", " +
                    nc +
                    ") is valid and unvisited. Enqueue it."
                )
                .line(18)
                .build()
            );
          }
        }
      }

      if (grid[r][c].type !== "start" && grid[r][c].type !== "end") {
        grid[r][c].state = "visited";
      }
    }

    if (found) {
      let currKey = input.end[0] + "," + input.end[1];
      const path: string[] = [];
      const startKey = input.start[0] + "," + input.start[1];
      while (currKey && currKey !== startKey) {
        path.push(currKey);
        currKey = parent.get(currKey)!;
      }

      for (const p of path.reverse()) {
        const [pr, pc] = p.split(",").map(Number);
        if (grid[pr][pc].type !== "end") {
          grid[pr][pc].state = "path";
        }
      }
      steps.push(
        step()
          .event({ type: "RETURN", functionName: "bfs", value: true, line: 10 })
          .returns(true)
          .viz(buildState())
          .explain(
            "Reconstructed shortest path from target back to start."
          )
          .line(10)
          .build()
      );
    } else {
      steps.push(
        step()
          .event({ type: "RETURN", functionName: "bfs", value: false, line: 22 })
          .returns(false)
          .viz(buildState())
          .explain(
            "Queue is empty and target was not found. No path exists."
          )
          .line(22)
          .build()
      );
    }

    return steps;
  },

  complexity: {
    time: "O(V + E)",
    space: "O(V)",
    timeDescription: "Vertices are cells, edges are neighbors.",
    spaceDescription: "Queue and visited set can hold up to V nodes.",
  },

  visualizationType: "grid",
};

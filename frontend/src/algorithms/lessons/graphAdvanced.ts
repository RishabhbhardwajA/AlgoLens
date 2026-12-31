import { adjacency, graphState, readGraph, verticesOf } from "./graphInput";
import { fields, integer, matrix, requireInput } from "./inputs";
import { lesson, table } from "./lesson";

const provinces = lesson({
  id: "number-of-provinces", example: [[1, 1, 0], [1, 1, 0], [0, 0, 1]], output: 2,
  constraints: "A symmetric 1–10 square binary adjacency matrix. The diagonal can contain either value.",
  application: "Group services with direct or indirect connections given a connectivity matrix.",
  pitfall: "A vertex without off-diagonal links is still a component.",
  pseudocode: ["Choose any unlabeled vertex as the next component root.", "Follow matrix neighbors and assign the same group."],
  read(raw) {
    const grid = matrix(raw, 10, 0, 1);
    requireInput(grid.length === grid[0].length && grid.every((row, i) => row.every((value, j) => value === grid[j][i])),
      "Enter a square symmetric matrix.");
    return grid;
  },
  run(grid, show) {
    const groups = grid.map(() => 0);
    let count = 0;
    const visit = (vertex: number) => {
      groups[vertex] = count;
      show(2, table("Adjacency matrix and group labels", [...grid, groups], [grid.length, vertex]),
        "Label this vertex, then scan its row for connected neighbors.", { component: count });
      grid[vertex].forEach((connected, neighbor) => {
        if (connected && !groups[neighbor]) visit(neighbor);
      });
    };
    for (let vertex = 0; vertex < grid.length; vertex++) {
      if (groups[vertex]) continue;
      count++;
      show(1, table("Adjacency matrix and group labels", [...grid, groups], [grid.length, vertex]),
        "Begin another component from the next unlabeled vertex.", { component: count });
      visit(vertex);
    }
    return count;
  },
});

const tarjan = lesson({
  id: "tarjan-scc", example: { vertices: 5, edges: [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4], [4, 3]] },
  output: [[0, 1, 2], [3, 4]],
  constraints: "A directed graph with 0–18 vertices and up to 48 edges. Parallel edges and self-loops are allowed.",
  application: "Find mutually reachable dependency groups in a directed network.",
  pitfall: "Use the discovery index of an already discovered neighbor only while it remains on the active stack.",
  pseudocode: ["Record discovery order, initialize the low link, and push the vertex.", "Update low links using DFS tree children and on-stack edges.", "When discovery equals low link, pop the full strongly connected component."],
  read: (raw) => readGraph(raw, { directed: true }),
  run(graph, show) {
    const vertices = verticesOf(graph);
    const neighbors = adjacency(graph);
    const discovery = vertices.map(() => -1);
    const low = vertices.map(() => -1);
    const stack: number[] = [];
    const onStack = new Set<number>();
    const group = vertices.map(() => -1);
    let clock = 0;
    let groups = 0;
    const view = (vertex: number, row: number, edge?: number) =>
      graphState(graph, { title: "Discovery, low links, and components", values: [discovery, low, group],
        active: [row, vertex], rowLabels: ["Discovery", "Low link", "Component"] },
        { activeVertex: vertex, activeEdge: edge, visited: [...onStack], groups: group });
    function visit(vertex: number) {
      discovery[vertex] = low[vertex] = clock++;
      stack.push(vertex);
      onStack.add(vertex);
      show(1, view(vertex, 0), "Assign the next discovery number and push this vertex.", { stack });
      for (const { to, edge } of neighbors[vertex]) {
        if (discovery[to] === -1) {
          visit(to);
          low[vertex] = Math.min(low[vertex], low[to]);
        } else if (onStack.has(to)) {
          low[vertex] = Math.min(low[vertex], discovery[to]);
        }
        show(2, view(vertex, 1, edge), "An eligible DFS edge can connect this branch to an earlier active vertex.", { stack });
      }
      if (low[vertex] === discovery[vertex]) {
        const component: number[] = [];
        let member: number;
        do {
          member = stack.pop()!;
          onStack.delete(member);
          group[member] = groups;
          component.push(member);
        } while (member !== vertex);
        groups++;
        show(3, view(vertex, 2), "Pop the current strongly connected component at its root.", { component, stack });
      }
    }
    for (const vertex of vertices) if (discovery[vertex] === -1) visit(vertex);
    const result = new Map<number, number[]>();
    for (const vertex of vertices) {
      const members = result.get(group[vertex]) ?? [];
      members.push(vertex);
      result.set(group[vertex], members);
    }
    return [...result.values()];
  },
});

const edmondsKarp = lesson({
  id: "edmonds-karp", example: { vertices: 4, edges: [[0, 1, 3], [0, 2, 2], [1, 2, 1], [1, 3, 2], [2, 3, 3]], source: 0, sink: 3 },
  output: { flow: 5, sourceSide: [0] },
  constraints: "A directed graph with 2–10 vertices, up to 48 edges and integer capacity 0–20. Source and sink must differ.",
  application: "Compute a small network throughput and an associated minimum cut.",
  pitfall: "Reverse residual capacity is required to undo earlier routing choices.",
  pseudocode: ["Build residual capacities, adding parallel edge capacities.", "Find an augmenting path in the residual graph with breadth-first search.", "Push its bottleneck and add reverse residual capacity."],
  read(raw) {
    const input = fields(raw, ["vertices", "edges", "source", "sink"]);
    const graph = readGraph({ vertices: input.vertices, edges: input.edges, source: input.source },
      { directed: true, weighted: true, source: true, min: 0, max: 20, vertices: 10 });
    const sink = integer(input.sink, 0, graph.vertices - 1, "Sink");
    requireInput(sink !== graph.source, "Source and sink must differ.");
    return { graph, sink };
  },
  run({ graph, sink }, show) {
    const vertices = verticesOf(graph);
    const residual = vertices.map(() => vertices.map(() => 0));
    const neighbors = vertices.map(() => new Set<number>());
    for (const { from, to, weight } of graph.edges) {
      residual[from][to] += weight;
      neighbors[from].add(to);
      neighbors[to].add(from);
    }
    const labels = vertices.map(String);
    const view = (active?: [number, number], visited?: number[]) =>
      graphState(graph, { title: "Residual capacity by source and destination", values: residual,
        active, rowLabels: labels, columnLabels: labels }, { visited, activeVertex: active?.[0] });
    let flow = 0;
    show(1, view(), "Enter the available capacity between each ordered vertex pair.");
    for (;;) {
      const parent = vertices.map(() => -1);
      const queue = [graph.source];
      parent[graph.source] = graph.source;
      for (let i = 0; i < queue.length && parent[sink] < 0; i++) {
        const from = queue[i];
        for (const to of neighbors[from]) {
          if (parent[to] >= 0 || residual[from][to] === 0) continue;
          parent[to] = from;
          queue.push(to);
        }
      }
      if (parent[sink] < 0) {
        const sourceSide = vertices.filter((vertex) => parent[vertex] >= 0);
        show(2, view(undefined, sourceSide), "The sink is unreachable. The reached vertices lie on the source side of a minimum cut.", { flow, sourceSide });
        return { flow, sourceSide };
      }
      const path = [sink];
      let push = Infinity;
      for (let vertex = sink; vertex !== graph.source; vertex = parent[vertex]) {
        path.push(parent[vertex]);
        push = Math.min(push, residual[parent[vertex]][vertex]);
      }
      path.reverse();
      show(2, view([path[0], path[1]], queue), "Breadth-first search found a shortest augmenting path in residual edges.", { path, push });
      for (let vertex = sink; vertex !== graph.source; vertex = parent[vertex]) {
        const from = parent[vertex];
        residual[from][vertex] -= push;
        residual[vertex][from] += push;
      }
      flow += push;
      show(3, view([path[0], path[1]], path), "Push the path bottleneck, reducing forward capacity and adding reverse capacity.", { path, push, flow });
    }
  },
});

export const advancedGraphLessons = [provinces, tarjan, edmondsKarp];

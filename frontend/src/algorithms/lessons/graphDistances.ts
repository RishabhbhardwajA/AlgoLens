import { adjacency, graphState, readGraph, verticesOf } from "./graphInput";
import { lesson } from "./lesson";

export const graphDistanceLessons = [
  lesson({
    id: "bellman-ford", example: { vertices: 4, edges: [[0, 1, 4], [0, 2, 5], [1, 2, -2]], source: 0 },
    output: { distances: [0, 4, 2, null], negativeCycle: false },
    constraints: "Directed weighted graph with 1–18 vertices, up to 48 edges, integral weights −100 through 100.",
    application: "Find shortest routes when a transition can earn a credit.",
    pitfall: "An unreachable negative cycle does not invalidate distances from this source.",
    pseudocode: ["Set source distance to zero and leave other distances unknown.",
      "For up to V−1 passes, relax each edge from a reachable vertex and stop when no distance improves.",
      "A further reachable improvement certifies a negative cycle."],
    read: (raw) => readGraph(raw, { directed: true, weighted: true, source: true }),
    run(graph, show) {
      const labels = verticesOf(graph).map(String);
      const dist: (number | null)[] = labels.map(() => null); dist[graph.source] = 0;
      const state = (activeEdge?: number, at = graph.source) =>
        graphState(graph, { title: "Source distances", values: [dist], active: [0, at], columnLabels: labels },
          { activeVertex: at, activeEdge });
      show(1, state(), "Only the source is reachable without an edge.");
      for (let pass = 1; pass < graph.vertices; pass++) {
        let changed = false;
        for (const [index, { from, to, weight }] of graph.edges.entries()) {
          if (dist[from] === null) continue;
          const candidate = dist[from]! + weight;
          if (candidate >= (dist[to] ?? Infinity)) continue;
          dist[to] = candidate; changed = true;
          show(2, state(index, to), "A better route through the highlighted edge replaces the previous distance.", { pass, candidate });
        }
        if (!changed) break;
      }
      const cycleEdge = graph.edges.findIndex(({ from, to, weight }) => dist[from] !== null && dist[from]! + weight < (dist[to] ?? Infinity));
      if (cycleEdge >= 0) {
        show(3, state(cycleEdge, graph.edges[cycleEdge].to), "This reachable edge still improves its distance after V−1 passes.");
        return { distances: null, negativeCycle: true };
      }
      show(3, state(), "No reachable edge can improve the completed distance table.");
      return { distances: dist, negativeCycle: false };
    },
  }),
  lesson({
    id: "floyd-warshall", example: { vertices: 3, edges: [[0, 1, 3], [1, 2, -1], [0, 2, 7]] },
    output: { distances: [[0, 3, 2], [null, 0, -1], [null, null, 0]], negativeCycle: false },
    constraints: "Directed weighted graph with up to 10 vertices and 48 edges.",
    application: "Precompute a small network’s distances for many source–destination queries.",
    pitfall: "The intermediate vertex must be the outer loop. A negative diagonal entry signals a negative cycle.",
    pseudocode: ["Seed distances with direct edges and zero on the diagonal.",
      "Allow one more intermediate vertex and compare each pair with its route through that vertex.",
      "Check the diagonal for a negative cycle."],
    read: (raw) => readGraph(raw, { directed: true, weighted: true, vertices: 10 }),
    run(graph, show) {
      const vertices = verticesOf(graph), labels = vertices.map(String);
      const dist: (number | null)[][] = vertices.map((row) => vertices.map((col) => row === col ? 0 : null));
      for (const { from, to, weight } of graph.edges) dist[from][to] = Math.min(dist[from][to] ?? Infinity, weight);
      show(1, graphState(graph, { title: "Pair distances", values: dist, rowLabels: labels, columnLabels: labels }), "Keep the cheapest direct edge between each pair.");
      for (const k of vertices) {
        for (const i of vertices) {
          for (const j of vertices) {
            if (dist[i][k] === null || dist[k][j] === null) continue;
            const candidate = dist[i][k]! + dist[k][j]!;
            if (candidate >= (dist[i][j] ?? Infinity)) continue;
            dist[i][j] = candidate;
            show(2, graphState(graph, { title: "Pair distances", values: dist, active: [i, j], rowLabels: labels,
              columnLabels: labels, dependencies: [[i, k], [k, j]] }, { activeVertex: k }),
            "Passing through the newly allowed intermediate improves the pair distance.", { k, candidate });
          }
        }
      }
      const negativeCycle = vertices.some((i) => dist[i][i]! < 0);
      show(3, graphState(graph, { title: "Pair distances", values: dist, rowLabels: labels, columnLabels: labels }),
        negativeCycle ? "A negative diagonal entry certifies a negative cycle." : "All allowed intermediate vertices have been considered.");
      return { distances: negativeCycle ? null : dist, negativeCycle };
    },
  }),
  lesson({
    id: "zero-one-bfs", example: { vertices: 5, edges: [[0, 1, 1], [0, 2, 0], [2, 1, 0], [1, 3, 1]], source: 0 },
    output: [0, 0, 0, 1, null], constraints: "Directed graph with 1–18 vertices. Edge weights must be zero or one.",
    application: "Minimize paid transitions when some transitions are free.",
    pitfall: "Put zero-cost improvements at the front of the deque and one-cost improvements at the back.",
    pseudocode: ["Seed the deque with distance zero for the source.",
      "Take the best candidate from the front and discard outdated entries.",
      "Relax neighbors and push them to the appropriate end."],
    read: (raw) => readGraph(raw, { directed: true, weighted: true, source: true, min: 0, max: 1 }),
    run(graph, show) {
      const adj = adjacency(graph), labels = verticesOf(graph).map(String);
      const dist: (number | null)[] = labels.map(() => null); dist[graph.source] = 0;
      const deque = new Map<number, [number, number]>([[0, [graph.source, 0]]]);
      let front = 0, back = 1;
      const state = (vertex: number, edge?: number) =>
        graphState(graph, { title: "Source distances", values: [dist], active: [0, vertex], columnLabels: labels },
          { activeVertex: vertex, activeEdge: edge });
      const pending = () => Array.from({ length: back - front }, (_, i) => deque.get(front + i)![0]);
      show(1, state(graph.source), "Begin with the source at zero.", { deque: pending() });
      while (front < back) {
        const [vertex, distance] = deque.get(front)!;
        deque.delete(front++);
        if (distance !== dist[vertex]) continue;
        show(2, state(vertex), "The deque front has the smallest pending distance.", { deque: pending() });
        for (const { to, edge, weight } of adj[vertex]) {
          const candidate = distance + weight;
          if (candidate >= (dist[to] ?? Infinity)) continue;
          dist[to] = candidate;
          deque.set(weight === 0 ? --front : back++, [to, candidate]);
          show(3, state(to, edge), weight ? "A cost-one edge goes to the back." : "A free edge goes to the front.", { deque: pending() });
        }
      }
      return dist;
    },
  }),
];

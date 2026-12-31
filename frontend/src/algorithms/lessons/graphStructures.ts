import { adjacency, graphState, readGraph, verticesOf } from "./graphInput";
import { lesson } from "./lesson";

function spanning(prim: boolean) {
  return lesson({
    id: prim ? "prim" : "kruskal",
    example: { vertices: 5, edges: [[0, 1, 4], [0, 2, 1], [2, 1, 2], [1, 3, 3], [2, 3, 6]] },
    output: { weight: 6, components: 2 }, constraints: "Undirected weighted graph. Up to 18 vertices and 48 edges, including disconnected or isolated vertices.",
    application: "Build the cheapest network that connects each reachable group.",
    pitfall: prim ? "Start another tree when the current frontier empties." : "Skip edges whose endpoints already belong to the same component.",
    pseudocode: [prim ? "Choose a new root when no frontier vertex remains." : "Sort edges by ascending weight and give each vertex its own set.",
      prim ? "Take the cheapest frontier vertex and update incident frontier edges." : "Keep an edge only when it joins two disjoint sets."],
    read: (raw) => readGraph(raw, { directed: false, weighted: true }),
    run(graph, show) {
      const vertices = verticesOf(graph), labels = vertices.map(String);
      const chosen: number[] = [];
      let weight = 0, components = graph.vertices;
      if (prim) {
        const adj = adjacency(graph);
        const visited = new Set<number>(), best: (number | null)[] = vertices.map(() => null), nextEdge = vertices.map(() => -1);
        components = 0;
        for (const root of vertices) {
          if (visited.has(root)) continue;
          best[root] = 0; components++;
          show(1, graphState(graph, { title: "Frontier costs", values: [best], columnLabels: labels, active: [0, root] },
            { activeVertex: root, markedEdges: chosen, visited: [...visited] }), "This vertex starts another tree.");
          while (true) {
            let vertex = -1;
            for (const candidate of vertices) {
              if (visited.has(candidate) || best[candidate] === null) continue;
              if (vertex === -1 || best[candidate]! < best[vertex]!) vertex = candidate;
            }
            if (vertex === -1) break;
            const edge = nextEdge[vertex];
            visited.add(vertex); weight += best[vertex]!;
            if (edge !== -1) chosen.push(edge);
            for (const neighbor of adj[vertex]) {
              if (visited.has(neighbor.to) || neighbor.weight >= (best[neighbor.to] ?? Infinity)) continue;
              best[neighbor.to] = neighbor.weight; nextEdge[neighbor.to] = neighbor.edge;
            }
            show(2, graphState(graph, { title: "Frontier costs", values: [best], columnLabels: labels, active: [0, vertex] },
              { activeVertex: vertex, activeEdge: edge, markedEdges: chosen, visited: [...visited] }),
            "Take the cheapest crossing edge and update frontier options.", { weight, components });
          }
        }
      } else {
        const parent = [...vertices], size = vertices.map(() => 1);
        function find(vertex: number): number {
          while (parent[vertex] !== vertex) {
            parent[vertex] = parent[parent[vertex]];
            vertex = parent[vertex];
          }
          return vertex;
        }
        const edges = graph.edges.map((edge, index) => ({ ...edge, index })).sort((a, b) => a.weight - b.weight);
        show(1, graphState(graph, { title: "Disjoint-set parents", values: [parent], columnLabels: labels }),
          "Each vertex starts as its own component.");
        for (const edge of edges) {
          let from = find(edge.from), to = find(edge.to);
          const merge = from !== to;
          if (merge) {
            if (size[from] < size[to]) [from, to] = [to, from];
            parent[to] = from; size[from] += size[to]; components--;
            chosen.push(edge.index); weight += edge.weight;
          }
          show(2, graphState(graph, { title: "Disjoint-set parents", values: [parent], columnLabels: labels },
            { activeEdge: edge.index, markedEdges: chosen }),
          merge ? "This edge joins two different components." : "Both endpoints are already connected. Skip this edge.", { components, weight });
        }
      }
      return { weight, components };
    },
  });
}

function lowLink(points: boolean) {
  return lesson({
    id: points ? "articulation-points" : "bridges",
    example: { vertices: 5, edges: [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4]] },
    output: points ? [1, 3] : [[1, 3], [3, 4]],
    constraints: "Undirected graph with up to 18 vertices and 48 edges. Parallel edges and self-loops are allowed.",
    application: "Identify single points of failure in a network.",
    pitfall: "Skip the parent edge by its identity. A parallel edge back to the parent can prevent a bridge.",
    pseudocode: ["Assign discovery time and initial low-link value when entering a vertex.",
      "Use back edges to lower the earliest reachable discovery time.",
      "After a child returns, compare its low-link value with the current vertex’s discovery time."],
    read: (raw) => readGraph(raw, { directed: false }),
    run(graph, show) {
      const vertices = verticesOf(graph), adj = adjacency(graph);
      const entry = vertices.map(() => -1), low = [...entry];
      const cuts = new Set<number>(), bridges: number[] = [];
      let clock = 0;
      const render = (vertex: number, line: number, message: string, activeEdge?: number) =>
        show(line, graphState(graph, { title: "Discovery and low-link values", values: [entry, low],
          active: [line === 1 ? 0 : 1, vertex], rowLabels: ["Discovery", "Low link"], columnLabels: vertices.map(String) },
        { activeVertex: vertex, activeEdge, markedEdges: bridges, visited: [...cuts] }), message);
      function visit(vertex: number, incoming: number) {
        entry[vertex] = low[vertex] = clock++;
        let children = 0;
        render(vertex, 1, "At discovery, the earliest reachable time is the vertex itself.");
        for (const { to, edge } of adj[vertex]) {
          if (edge === incoming) continue;
          if (entry[to] !== -1) {
            low[vertex] = Math.min(low[vertex], entry[to]);
            render(vertex, 2, "An edge to a discovered vertex may lower the low-link value.", edge);
          } else {
            children++;
            visit(to, edge);
            low[vertex] = Math.min(low[vertex], low[to]);
            if (low[to] > entry[vertex]) bridges.push(edge);
            if (incoming !== -1 && low[to] >= entry[vertex]) cuts.add(vertex);
            render(vertex, 3, "A child that cannot reach an earlier ancestor identifies a connectivity boundary.", edge);
          }
        }
        if (incoming === -1 && children > 1) {
          cuts.add(vertex);
          render(vertex, 3, "A DFS root is an articulation point when it has multiple DFS children.");
        }
      }
      for (const vertex of vertices) if (entry[vertex] === -1) visit(vertex, -1);
      if (points) return vertices.filter((vertex) => cuts.has(vertex));
      return [...bridges].sort((a, b) => a - b).map((edge) => [graph.edges[edge].from, graph.edges[edge].to]);
    },
  });
}

export const graphStructureLessons = [
  spanning(false), spanning(true), lowLink(false), lowLink(true),
  lesson({
    id: "kosaraju", example: { vertices: 5, edges: [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 3]] },
    output: [[0, 1, 2], [3, 4]], constraints: "Directed graph with at most 18 vertices and 48 edges.",
    application: "Collapse mutually reachable tasks into dependency groups.",
    pitfall: "The second traversal uses the transpose in reverse finishing order, rather than discovery order.",
    pseudocode: ["Run DFS and record vertices when their calls finish.",
      "Reverse all edges and start a DFS from each unassigned vertex in reverse finishing order."],
    read: (raw) => readGraph(raw, { directed: true }),
    run(graph, show) {
      const vertices = verticesOf(graph), seen = new Set<number>(), order: number[] = [];
      const adj = adjacency(graph);
      function finish(vertex: number) {
        seen.add(vertex);
        for (const { to } of adj[vertex]) if (!seen.has(to)) finish(to);
        order.push(vertex);
        show(1, graphState(graph, { title: "Finishing order", values: [order] },
          { activeVertex: vertex, visited: [...seen] }), "Record this vertex after all descendants finish.", { order });
      }
      for (const vertex of vertices) if (!seen.has(vertex)) finish(vertex);
      const transpose = { ...graph, edges: graph.edges.map((edge) => ({ ...edge, from: edge.to, to: edge.from })) };
      const reversed = adjacency(transpose), groups = vertices.map(() => -1), result: number[][] = [];
      function collect(vertex: number, group: number) {
        groups[vertex] = group; result[group].push(vertex);
        show(2, graphState(transpose, { title: "Component labels", values: [groups], columnLabels: vertices.map(String), active: [0, vertex] },
          { activeVertex: vertex, groups }), "Reachability in the transpose grows exactly this strongly connected component.");
        for (const { to } of reversed[vertex]) if (groups[to] === -1) collect(to, group);
      }
      for (let i = order.length - 1; i >= 0; i--) {
        if (groups[order[i]] !== -1) continue;
        result.push([]);
        collect(order[i], result.length - 1);
      }
      const ordered: number[][] = result.map(() => []);
      for (const vertex of vertices) ordered[groups[vertex]].push(vertex);
      return ordered;
    },
  }),
];

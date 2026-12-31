import { lesson } from "./lesson";
import { adjacency, graphState, readGraph, verticesOf } from "./graphInput";

function componentLesson(coloring: boolean) {
  return lesson({
    id: coloring ? "bipartite-graph" : "connected-components",
    example: coloring ? { vertices: 5, edges: [[0, 1], [1, 2], [2, 3], [3, 0]] }
      : { vertices: 5, edges: [[0, 2], [1, 2], [3, 4]] }, output: coloring ? true : [[0, 1, 2], [3, 4]],
    constraints: "Undirected graph of 0–18 vertices and at most 48 edges. Vertex indices start at 0.",
    application: coloring ? "Check whether neighboring tasks can use opposite groups." : "Identify independent groups in a network.",
    pitfall: coloring ? "An isolated component may contain an odd cycle. Start a search at every uncolored vertex." : "An isolated vertex is a component of size one.",
    pseudocode: ["Start a FIFO traversal at each previously unmarked vertex.",
      coloring ? "Assign the opposite color to each uncolored neighbor and stop if a same-color edge is found."
        : "Assign each newly discovered neighbor to the current component."],
    read: (raw) => readGraph(raw, { directed: false }),
    run(graph, show) {
      const adj = adjacency(graph), vertices = verticesOf(graph), group = vertices.map(() => -1);
      const components: number[][] = [];
      for (const first of vertices) {
        if (group[first] !== -1) continue;
        const queue = [first];
        const id = components.length;
        group[first] = coloring ? 0 : id;
        const snapshot = (activeVertex: number, activeEdge?: number) =>
          graphState(graph, { title: coloring ? "Two-color assignment" : "Component assignment",
            values: [group.map((value) => value === -1 ? null : value)], columnLabels: vertices.map(String), active: [0, activeVertex] },
          { activeVertex, activeEdge, groups: group, visited: vertices.filter((v) => group[v] !== -1) });
        show(1, snapshot(first), "Start a new traversal because this vertex has not been reached.", { queue });
        for (let head = 0; head < queue.length; head++) {
          const vertex = queue[head];
          for (const { to, edge } of adj[vertex]) {
            if (group[to] === -1) {
              group[to] = coloring ? 1 - group[vertex] : id;
              queue.push(to);
              show(2, snapshot(to, edge), "The edge discovers an unmarked neighbor.", { queue: queue.slice(head + 1) });
            } else if (coloring && group[to] === group[vertex]) {
              show(2, snapshot(vertex, edge), "Both endpoints use the same color. A two-coloring is impossible.", { vertex, to });
              return false;
            }
          }
        }
        components.push([]);
      }
      if (!vertices.length) show(1, graphState(graph, { title: "Empty graph", values: [] }), "There are no vertices to visit.");
      if (coloring) return true;
      for (const vertex of vertices) components[group[vertex]].push(vertex);
      return components;
    },
  });
}

function topoLesson(distance: boolean) {
  return lesson({
    id: distance ? "shortest-path-dag" : "kahn-topological-sort",
    example: distance ? { vertices: 4, edges: [[0, 1, 2], [0, 2, 7], [1, 2, -4], [2, 3, 3]], source: 0 }
      : { vertices: 4, edges: [[0, 2], [1, 2], [2, 3]] },
    output: distance ? [0, 2, -2, 1] : [0, 1, 2, 3],
    constraints: "Directed graph of at most 18 vertices and 48 edges. A cycle produces null.",
    application: distance ? "Compute a lowest-cost chain of dependency transitions." : "Schedule tasks in dependency order.",
    pitfall: "A vertex becomes ready only after all incoming edges are removed, including parallel edges.",
    pseudocode: ["Count incoming edges and enqueue all zero-indegree vertices.",
      "Remove the next ready vertex. Update each outgoing neighbor, then enqueue it if its indegree becomes zero.",
      "Reject a cycle if not all vertices were processed."],
    read: (raw) => readGraph(raw, { directed: true, weighted: distance, source: distance }),
    run(graph, show) {
      const adj = adjacency(graph), vertices = verticesOf(graph);
      const indegree = vertices.map(() => 0), dist: (number | null)[] = vertices.map(() => null);
      if (distance) dist[graph.source] = 0;
      for (const edge of graph.edges) indegree[edge.to]++;
      const order: number[] = [], queue = vertices.filter((vertex) => indegree[vertex] === 0);
      const snapshot = (activeVertex?: number, activeEdge?: number) =>
        graphState(graph, { title: "Topological state", values: distance ? [indegree, dist] : [indegree],
          rowLabels: distance ? ["Indegree", "Distance"] : ["Indegree"], columnLabels: vertices.map(String),
          active: activeVertex === undefined ? undefined : [0, activeVertex] }, { activeVertex, activeEdge, visited: order });
      show(1, snapshot(), "Vertices with no incoming edges can be processed now.", { queue });
      for (let head = 0; head < queue.length; head++) {
        const vertex = queue[head];
        order.push(vertex);
        show(2, snapshot(vertex), "Remove the next ready vertex.", { order, queue: queue.slice(head + 1) });
        for (const { to, edge, weight } of adj[vertex]) {
          if (distance && dist[vertex] !== null) {
            const candidate = dist[vertex]! + weight;
            dist[to] = Math.min(dist[to] ?? Infinity, candidate);
          }
          if (--indegree[to] === 0) queue.push(to);
          show(2, snapshot(to, edge), distance ? "Relax from this predecessor, then remove its incoming dependency."
            : "Remove one incoming edge from the neighbor.", { queue: queue.slice(head + 1) });
        }
      }
      if (order.length !== graph.vertices) {
        show(3, snapshot(), "Some vertices still depend on each other, so no topological order exists.", { order });
        return null;
      }
      return distance ? dist : order;
    },
  });
}

export const graphTraversalLessons = [componentLesson(false), componentLesson(true), topoLesson(false), topoLesson(true)];

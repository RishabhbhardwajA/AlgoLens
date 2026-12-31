import type { TraceGraph, TraceTable, VisualizationState } from "@/engine/executionTypes";
import { fields, integer, requireInput } from "./inputs";

export interface Edge {
  from: number;
  to: number;
  weight: number;
}
export interface GraphInput {
  vertices: number;
  edges: Edge[];
  directed: boolean;
  weighted: boolean;
  source: number;
}
export interface Neighbor { to: number; edge: number; weight: number }

export function readGraph(raw: unknown, options: {
  directed: boolean; weighted?: boolean; source?: boolean; min?: number; max?: number; vertices?: number;
}): GraphInput {
  const input = fields(raw, options.source ? ["vertices", "edges", "source"] : ["vertices", "edges"]);
  const vertices = integer(input.vertices, options.source ? 1 : 0, options.vertices ?? 18, "Vertex count");
  requireInput(Array.isArray(input.edges) && input.edges.length <= 48, "Enter up to 48 edges.");
  const edges = input.edges.map((rawEdge) => {
    requireInput(Array.isArray(rawEdge) && rawEdge.length === (options.weighted ? 3 : 2),
      options.weighted ? "Weighted edges require [from, to, weight]." : "Edges require [from, to].");
    return {
      from: integer(rawEdge[0], 0, vertices - 1, "Edge source"),
      to: integer(rawEdge[1], 0, vertices - 1, "Edge destination"),
      weight: options.weighted ? integer(rawEdge[2], options.min ?? -100, options.max ?? 100, "Edge weight") : 1,
    };
  });
  return { vertices, edges, directed: options.directed, weighted: Boolean(options.weighted),
    source: options.source ? integer(input.source, 0, vertices - 1, "Source") : 0 };
}

export function adjacency(graph: GraphInput): Neighbor[][] {
  const result: Neighbor[][] = Array.from({ length: graph.vertices }, () => []);
  for (const [edge, { from, to, weight }] of graph.edges.entries()) {
    result[from].push({ to, edge, weight });
    if (!graph.directed && from !== to) result[to].push({ to: from, edge, weight });
  }
  return result;
}

export function graphState(
  input: GraphInput,
  table: TraceTable,
  state: Omit<TraceGraph, "vertices" | "edges" | "directed"> = {}
): VisualizationState {
  const edges = input.weighted ? input.edges : input.edges.map(({ from, to }) => ({ from, to }));
  return { type: "trace-table", table, graph: { vertices: input.vertices, directed: input.directed, edges, ...state } };
}

export const verticesOf = (input: GraphInput) => Array.from({ length: input.vertices }, (_, vertex) => vertex);

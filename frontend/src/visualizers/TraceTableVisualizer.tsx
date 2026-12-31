import { useId, useMemo, useState } from "react";
import { useCurrentStep, useExecutionStore } from "@/engine/useExecutionController";
import type { TraceGraph, TraceTable } from "@/engine/executionTypes";
import { PanZoomCanvas } from "@/components/PanZoomCanvas/PanZoomCanvas";

function CellTable({ table }: { table: TraceTable }) {
  if (!table.values.length) return null;
  const columns = Math.max(...table.values.map((row) => row.length));
  const dependencies = new Set(table.dependencies?.map(([r, c]) => `${r}:${c}`));
  return (
    <table className="border-separate border-spacing-1 text-center text-sm" aria-label={table.title || "Execution table"}>
      <caption className="mb-2 font-semibold text-slate-800">
        {table.title}
        {table.active && <span className="sr-only">. Active cell at row {table.active[0]}, column {table.active[1]}</span>}
      </caption>
      <thead><tr><td />{Array.from({ length: columns }, (_, index) => (
        <th key={index} scope="col" className="min-w-9 text-xs text-slate-700">{table.columnLabels?.[index] ?? index}</th>
      ))}</tr></thead>
      <tbody>
        {table.values.map((row, y) => (
          <tr key={y}>
            <th scope="row" className="pr-1 text-xs text-slate-700">{table.rowLabels?.[y] ?? y}</th>
            {Array.from({ length: columns }, (_, x) => {
              const active = table.active?.[0] === y && table.active[1] === x;
              const dependency = dependencies.has(`${y}:${x}`);
              const value = row[x];
              const display = value == null ? "—" : String(value);
              return (
                <td key={x} data-state={active ? "active" : dependency ? "dependency" : "idle"}
                  className={`h-9 min-w-9 whitespace-nowrap rounded border px-1 font-mono ${active
                    ? "border-indigo-800 bg-indigo-700 font-bold text-white"
                    : dependency ? "border-teal-700 bg-teal-100 text-teal-950"
                      : "border-slate-200 bg-white/85 text-slate-800"}`}>
                  {(active || dependency) && <span className="sr-only">{active ? "Active: " : "Dependency: "}</span>}
                  {display}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function GraphDiagram({ graph }: { graph: TraceGraph }) {
  const arrow = useId().replace(/:/g, "");
  const width = 550, height = 330;
  const positions = Array.from({ length: graph.vertices }, (_, i) => {
    if (graph.vertices === 1) return { x: width / 2, y: height / 2 };
    const angle = i * 2 * Math.PI / graph.vertices - Math.PI / 2;
    return { x: width / 2 + 205 * Math.cos(angle), y: height / 2 + 120 * Math.sin(angle) };
  });
  const edgeGroups = new Map<string, number[]>();
  for (const [i, edge] of graph.edges.entries()) {
    const key = `${Math.min(edge.from, edge.to)}:${Math.max(edge.from, edge.to)}`;
    const group = edgeGroups.get(key) ?? [];
    group.push(i);
    edgeGroups.set(key, group);
  }
  const marked = new Set(graph.markedEdges);
  const visited = new Set(graph.visited);
  const groupColors = ["#e0e7ff", "#ccfbf1", "#fef3c7", "#fce7f3", "#e0f2fe"];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${graph.directed ? "Directed" : "Undirected"} graph with ${graph.vertices} vertices`}>
      <defs>
        <marker id={arrow} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0 0 L6 3 L0 6z" fill="#475569" />
        </marker>
      </defs>
      {graph.edges.map((edge, i) => {
        const { from, to } = edge, a = positions[from], b = positions[to];
        const peers = edgeGroups.get(`${Math.min(from, to)}:${Math.max(from, to)}`)!;
        const peer = peers.indexOf(i);
        const spread = (peer - (peers.length - 1) / 2) * Math.min(28, 125 / peers.length);
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
        const direction = from <= to ? 1 : -1;
        const mid = { x: (a.x + b.x) / 2 - dy * spread * direction, y: (a.y + b.y) / 2 + dx * spread * direction };
        const radius = 30 + peer * 8;
        const path = from === to
          ? `M${a.x - 10} ${a.y - 12} C${a.x - radius} ${a.y - radius},${a.x + radius} ${a.y - radius},${a.x + 12} ${a.y - 12}`
          : `M${a.x + dx * 17} ${a.y + dy * 17} Q${mid.x} ${mid.y} ${b.x - dx * 20} ${b.y - dy * 20}`;
        if (from === to) mid.y = a.y - radius + 3;
        const active = graph.activeEdge === i, selected = marked.has(i);
        const color = active ? "#4338ca" : selected ? "#047857" : "#64748b";
        return <g key={i}>
          <title>{from} {graph.directed ? "to" : "and"} {to}, weight {edge.weight ?? 1}{active ? ", active" : selected ? ", selected" : ""}</title>
          <path d={path} fill="none" stroke={color} strokeWidth={active || selected ? 3 : 1.4}
            strokeDasharray={active ? "5 2" : undefined} markerEnd={graph.directed ? `url(#${arrow})` : undefined} />
          {edge.weight !== undefined && <text x={mid.x} y={mid.y - 4} textAnchor="middle" fontSize="12"
            stroke="white" strokeWidth="3" paintOrder="stroke" fill={color}>{edge.weight}</text>}
        </g>;
      })}
      {positions.map(({ x, y }, i) => {
        const group = graph.groups?.[i] ?? -1, active = graph.activeVertex === i;
        return <g key={i}>
          <title>Vertex {i}{active ? ", active" : visited.has(i) ? ", visited" : ""}{group >= 0 ? `, group ${group}` : ""}</title>
          <circle cx={x} cy={y} r={16} fill={active ? "#4338ca" : group >= 0 ? groupColors[group % groupColors.length] : visited.has(i) ? "#ccfbf1" : "#fff"}
            stroke={active ? "#312e81" : "#475569"} strokeWidth={active ? 3 : 1.5} />
          <text x={x} y={y + 4} fill={active ? "white" : "#0f172a"} textAnchor="middle" fontSize="13">{i}</text>
        </g>;
      })}
    </svg>
  );
}

export function TraceTableVisualizer() {
  const step = useCurrentStep();
  const algorithm = useExecutionStore((state) => state.algorithm);
  const rawInput = useExecutionStore((state) => state.rawInput);
  const [view, setView] = useState("trace");
  const initial = useMemo(() => {
    if (step || !algorithm) return undefined;
    try {
      const parsed = algorithm.parseInput(rawInput);
      if (algorithm.validateInput(parsed).valid) return algorithm.initialVisualizationState?.(parsed);
    } catch {
      // InputEditor presents parse and validation errors.
    }
  }, [step, algorithm, rawInput]);
  const state = step?.visualizationState ?? initial;
  if (state?.type !== "trace-table" || (!state.table.values.length && !state.graph)) {
    return <p className="p-6 text-center text-sm text-slate-600">Run the algorithm to see its execution states.</p>;
  }
  const graph = state.graph;
  const adjacency = graph && view !== "trace" ? (() => {
    const weighted = graph.edges.some((edge) => edge.weight !== undefined);
    const neighbors: string[][][] = Array.from({ length: graph.vertices }, () =>
      Array.from({ length: graph.vertices }, () => []));
    for (const { from, to, weight } of graph.edges) {
      neighbors[from][to].push(String(weight ?? 1));
      if (!graph.directed && from !== to) neighbors[to][from].push(String(weight ?? 1));
    }
    if (view === "list") {
      return {
        title: "Adjacency list",
        values: neighbors.map((row) => [row.flatMap((weights, vertex) =>
          weights.map((weight) => weighted ? `${vertex} (${weight})` : String(vertex))).join(", ") || null]),
        columnLabels: ["Neighbors"],
      };
    }
    return { title: "Adjacency matrix", values: neighbors.map((row) => row.map((weights) => weights.join(", ") || null)) };
  })() : undefined;
  return (
    <PanZoomCanvas className="h-full" extraControls={graph ? (
      <select aria-label="Graph table view" className="rounded bg-white px-2 py-1 text-xs text-slate-800"
        value={view} onChange={(event) => setView(event.target.value)}>
        <option value="trace">Execution trace</option>
        <option value="matrix">Adjacency matrix</option>
        <option value="list">Adjacency list</option>
      </select>
    ) : undefined}>
      <div className="flex flex-col items-center gap-2 p-4">
        {graph && <GraphDiagram graph={graph} />}
        <CellTable table={adjacency ?? state.table} />
      </div>
    </PanZoomCanvas>
  );
}

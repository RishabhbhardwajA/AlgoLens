import type { CallFrame, ExecutionStep, TraceTable, VisualizableAlgorithm, VisualizationState } from "@/engine/executionTypes";
import { EXPANDED_META } from "@/data/expandedCatalog";
import { requireInput } from "./inputs";

type Show = (line: number, state: VisualizationState, explanation: string, values?: Record<string, unknown>, stack?: CallFrame[]) => void;
export const TRACE_STEP_LIMIT = 1100;
const MAX_JSON_LENGTH = 16000;
const initial: VisualizationState = { type: "trace-table", table: { title: "", values: [] } };

interface Definition<Input> {
  id: string;
  example: unknown;
  output: unknown;
  constraints: string;
  application: string;
  pitfall: string;
  pseudocode: string[];
  read: (raw: unknown) => Input;
  run: (input: Input, show: Show) => unknown;
  preview?: (input: Input) => VisualizationState;
  visualizationType?: "tree" | "trace-table";
  randomInput?: () => unknown;
}

export function table(
  title: string,
  values: TraceTable["values"],
  active?: TraceTable["active"],
  dependencies?: TraceTable["dependencies"],
  labels?: Pick<TraceTable, "rowLabels" | "columnLabels">
): VisualizationState {
  return {
    type: "trace-table",
    table: { title, values, active, dependencies, ...labels },
  };
}

export function lesson<Input>(definition: Definition<Input>): VisualizableAlgorithm {
  const { id, read, run, preview } = definition;
  const meta = EXPANDED_META.find((item) => item.id === id);
  if (!meta) throw new Error(`Missing catalog metadata for ${id}.`);
  const visualizationType = definition.visualizationType ?? "trace-table";
  const sourceCode = [...definition.pseudocode, "Return the result."].join("\n");
  return {
    id,
    name: meta.name,
    category: meta.category,
    difficulty: meta.difficulty,
    description: meta.description,
    sourceCode,
    language: "plaintext",
    tags: meta.tags,
    randomInput: definition.randomInput,
    defaultInput: JSON.stringify(definition.example),
    complexity: { time: meta.timeComplexity, space: meta.spaceComplexity },
    visualizationType,
    lesson: {
      approach: meta.subcategory,
      constraints: definition.constraints,
      application: definition.application,
      pitfall: definition.pitfall,
      exampleOutput: definition.output,
    },
    parseInput(raw) {
      if (typeof raw !== "string") return raw;
      requireInput(raw.length <= MAX_JSON_LENGTH, "Algorithm JSON is limited to 16,000 characters.");
      return JSON.parse(raw) as unknown;
    },
    validateInput(input) {
      try {
        read(input);
        return { valid: true };
      } catch (error) {
        return { valid: false, error: error instanceof Error ? error.message : "Invalid algorithm input." };
      }
    },
    initialVisualizationState(input) {
      return preview?.(read(input)) ?? initial;
    },
    execute(input) {
      const checked = read(input);
      const steps: ExecutionStep[] = [];
      let latest = preview?.(checked) ?? initial;
      function show(line: number, state: VisualizationState, explanation: string, values = {}, stack: CallFrame[] = []) {
        if (steps.length >= TRACE_STEP_LIMIT - 1) throw new Error("This input exceeds the trace limit.");
        latest = structuredClone(state);
        steps.push({
          id: steps.length + 1, line, event: { type: "STEP", description: explanation, line },
          functionName: meta!.name, explanation, callStack: structuredClone(stack), localVariables: structuredClone(values),
          visualizationState: latest,
        });
      }
      const result = run(checked, show);
      const line = definition.pseudocode.length + 1;
      steps.push({
        id: steps.length + 1, line, event: { type: "RETURN", functionName: meta.name, value: result, line },
        functionName: meta.name, explanation: "The recorded transitions determine this result.", callStack: [],
        localVariables: { result }, visualizationState: latest, returnValue: result,
      });
      return steps;
    },
  };
}

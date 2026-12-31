import {
  type VisualizableAlgorithm,
  type VisualizationState,
  type LinkedListNodeState,
  type ExecutionStep,
} from "@/engine/executionTypes";
import { resetStepCounter, step, frame } from "@/engine/stepBuilder";
import { isFiniteTraceArray } from "../numericInput";

interface CycleInput {
  values: number[];
  cyclePos: number | null;
}

function tailTarget(input: CycleInput): string | null {
  return input.cyclePos === null ? null : String(input.cyclePos + 1);
}

const CYCLE_SOURCE = {
  typescript: [
    "function hasCycle(head: ListNode | null): boolean {",
    "  if (!head || !head.next) return false;",
    "",
    "  let slow: ListNode | null = head;",
    "  let fast: ListNode | null = head;",
    "",
    "  while (fast !== null && fast.next !== null) {",
    "    slow = slow.next;         // Move 1 step",
    "    fast = fast.next.next;    // Move 2 steps",
    "",
    "    if (slow === fast) {",
    "      return true;            // Collision detected!",
    "    }",
    "  }",
    "",
    "  return false;               // Fast reached null (no cycle)",
    "}",
  ].join("\n"),

  python: [
    "def hasCycle(head: Optional[ListNode]) -> bool:",
    "    if not head or not head.next:",
    "        return False",
    "",
    "    slow, fast = head, head",
    "",
    "    while fast and fast.next:",
    "        slow = slow.next          # Move 1 step",
    "        fast = fast.next.next     # Move 2 steps",
    "",
    "        if slow == fast:",
    "            return True           # Collision detected!",
    "",
    "    return False",
  ].join("\n"),

  java: [
    "public boolean hasCycle(ListNode head) {",
    "    if (head == null || head.next == null) return false;",
    "",
    "    ListNode slow = head;",
    "    ListNode fast = head;",
    "",
    "    while (fast != null && fast.next != null) {",
    "        slow = slow.next;        // Move 1 step",
    "        fast = fast.next.next;   // Move 2 steps",
    "",
    "        if (slow == fast) {",
    "            return true;         // Collision detected!",
    "        }",
    "    }",
    "",
    "    return false;",
    "}",
  ].join("\n"),

  cpp: [
    "bool hasCycle(ListNode *head) {",
    "    if (!head || !head->next) return false;",
    "",
    "    ListNode *slow = head;",
    "    ListNode *fast = head;",
    "",
    "    while (fast != nullptr && fast->next != nullptr) {",
    "        slow = slow->next;       // Move 1 step",
    "        fast = fast->next->next; // Move 2 steps",
    "",
    "        if (slow == fast) {",
    "            return true;         // Collision detected!",
    "        }",
    "    }",
    "",
    "    return false;",
    "}",
  ].join("\n"),
};

export const detectCycle: VisualizableAlgorithm<CycleInput> = {
  id: "detect-cycle",
  name: "Linked List Cycle (Floyd's)",
  category: "Linked List",
  difficulty: "Easy",
  description:
    "Detect cycles with Floyd’s algorithm. Use values and a zero-based cyclePos to connect the tail, or set cyclePos to null for a linear list.",
  sourceCode: CYCLE_SOURCE,
  language: "typescript",

  parseInput(raw: unknown): CycleInput {
    const input = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(input)) return { values: input, cyclePos: input.length >= 2 ? 1 : null };
    return input as CycleInput;
  },

  validateInput(input: CycleInput): { valid: boolean; error?: string } {
    if (!isFiniteTraceArray(input?.values)) {
      return { valid: false, error: "Enter up to 100 finite list values." };
    }
    if (input.cyclePos !== null &&
        (!Number.isInteger(input.cyclePos) || input.cyclePos < 0 || input.cyclePos >= input.values.length)) {
      return { valid: false, error: "cyclePos must be null or a valid zero-based index." };
    }
    return { valid: true };
  },

  initialVisualizationState(input: CycleInput): VisualizationState {
    const cycleTargetId = tailTarget(input);
    const nodes: LinkedListNodeState[] = input.values.map((val, idx) => ({
      id: String(idx + 1),
      value: val,
      state: "default",
      pointers: idx === 0 ? ["head", "slow", "fast"] : [],
      nextId: idx < input.values.length - 1 ? String(idx + 2) : cycleTargetId,
      isHead: idx === 0,
    }));

    return {
      type: "linked-list",
      nodes,
      cycleTargetId,
      pointers: { slow: nodes[0]?.id ?? null, fast: nodes[0]?.id ?? null },
    };
  },

  execute(input: CycleInput): ExecutionStep[] {
    resetStepCounter();
    const steps: ExecutionStep[] = [];
    const nodeIds = input.values.map((_, idx) => String(idx + 1));
    const cycleEntryId = tailTarget(input);
    const nextMap = new Map(nodeIds.map((id, idx) => [id, nodeIds[idx + 1] ?? cycleEntryId]));
    const next = (id: string | null) => id === null ? null : (nextMap.get(id) ?? null);

    function capture(slowId: string | null, fastId: string | null): VisualizationState {
      const nodes: LinkedListNodeState[] = input.values.map((val, idx) => {
        const id = nodeIds[idx];
        const ptrs: string[] = [];
        if (slowId === id) ptrs.push("slow");
        if (fastId === id) ptrs.push("fast");

        let state: LinkedListNodeState["state"] = "default";
        if (slowId === id && fastId === id) state = "found";
        else if (slowId === id) state = "pointer-left";
        else if (fastId === id) state = "pointer-right";

        return {
          id,
          value: val,
          state,
          pointers: ptrs,
          nextId: next(id),
          isHead: id === "1",
        };
      });

      return {
        type: "linked-list",
        nodes,
        cycleTargetId: cycleEntryId,
        pointers: { slow: slowId, fast: fastId },
      };
    }

    let slow: string | null = nodeIds[0] ?? null;
    let fast: string | null = slow;

    // Initialization step
    steps.push(
      step()
        .line(4)
        .fn("hasCycle")
        .event({
          type: "STEP",
          description: "Initialize slow and fast pointers at head node.",
          line: 4,
        })
        .callStack([frame("f0", "hasCycle", { head: slow }, { slow, fast }, 4)])
        .variables({ slow, fast })
        .viz(capture(slow, fast))
        .explain(slow ? "Both pointers start at the head." : "The list has no head.")
        .build()
    );

    let round = 0;
    while (fast !== null && next(fast) !== null) {
      round++;

      // Condition check
      steps.push(
        step()
          .line(7)
          .fn("hasCycle")
          .event({
            type: "COMPARE",
            left: `fast(${fast})`,
            right: "null",
            operator: "!==",
            result: true,
            line: 7,
          })
          .callStack([frame("f0", "hasCycle", {}, { slow, fast }, 7)])
          .variables({ slow, fast, round })
          .viz(capture(slow, fast))
          .explain(`Iteration ${round}: fast pointer is valid. Advancing pointers.`)
          .build()
      );

      // Move slow 1 step
      const oldSlow = slow;
      slow = next(slow);
      steps.push(
        step()
          .line(8)
          .fn("hasCycle")
          .event({
            type: "POINTER_MOVE",
            pointer: "slow",
            from: oldSlow === null ? -1 : Number(oldSlow),
            to: slow === null ? -1 : Number(slow),
            line: 8,
          })
          .callStack([frame("f0", "hasCycle", {}, { slow, fast, round }, 8)])
          .variables({ slow, fast, round })
          .viz(capture(slow, fast))
          .explain(`Slow pointer moves 1 step forward: from Node ${oldSlow} ➔ Node ${slow}.`)
          .build()
      );

      // Move fast 2 steps
      const oldFast = fast;
      const step1 = next(fast);
      fast = next(step1);

      steps.push(
        step()
          .line(9)
          .fn("hasCycle")
          .event({
            type: "POINTER_MOVE",
            pointer: "fast",
            from: parseInt(oldFast, 10),
            to: fast === null ? -1 : Number(fast),
            line: 9,
          })
          .callStack([frame("f0", "hasCycle", {}, { slow, fast, round }, 9)])
          .variables({ slow, fast, round })
          .viz(capture(slow, fast))
          .explain(`Fast pointer moves 2 steps forward: from Node ${oldFast} ➔ Node ${step1} ➔ Node ${fast}.`)
          .build()
      );

      // Compare slow === fast
      const isCollision = slow !== null && slow === fast;
      steps.push(
        step()
          .line(11)
          .fn("hasCycle")
          .event({
            type: "COMPARE",
            left: `slow(${slow})`,
            right: `fast(${fast})`,
            operator: "===",
            result: isCollision,
            line: 11,
          })
          .callStack([frame("f0", "hasCycle", {}, { slow, fast, isCollision }, 11)])
          .variables({ slow, fast, isCollision })
          .viz(capture(slow, fast))
          .explain(
            isCollision
              ? `COLLISION! Slow and Fast met at Node ${slow}. Cycle is proven!`
              : `Slow (Node ${slow}) !== Fast (Node ${fast}). Gap between pointers is closing.`
          )
          .build()
      );

      if (isCollision) {
        steps.push(
          step()
            .line(12)
            .fn("hasCycle")
            .event({
              type: "RETURN",
              functionName: "hasCycle",
              value: true,
              line: 12,
            })
            .callStack([])
            .variables({ result: true, collisionNode: slow })
            .viz(capture(slow, fast))
            .returns(true)
            .explain(`Cycle confirmed! Fast caught up to slow at Node ${slow}. Return true.`)
            .build()
        );
        return steps;
      }
    }

    steps.push(
      step()
        .line(16)
        .fn("hasCycle")
        .event({ type: "RETURN", functionName: "hasCycle", value: false, line: 16 })
        .variables({ slow, fast, result: false })
        .viz(capture(slow, fast))
        .explain("The fast pointer reached the end of the list. No cycle exists.")
        .returns(false)
        .build()
    );
    return steps;
  },

  complexity: {
    time: "O(n)",
    space: "O(1)",
    timeDescription:
      "If a cycle of length C exists, the distance between fast and slow decreases by 1 in every iteration, guaranteeing collision in at most N + C steps (O(n) time).",
    spaceDescription:
      "Only two pointer variables (slow, fast) are used, requiring O(1) auxiliary memory.",
  },

  visualizationType: "linked-list",
  defaultInput: "[3, 2, 0, -4]",
  tags: ["linked-list", "two-pointer", "fast-slow", "cycle"],
};

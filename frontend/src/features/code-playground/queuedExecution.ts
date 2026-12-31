import type { ExecutionResult, TraceResult } from "@/types/multiLanguage";

const base = "/api/execution/jobs";
export interface ExecutionJob {
  id: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED" | "TIMED_OUT";
  error?: string;
  durationMs?: number;
  result?: ExecutionResult | TraceResult;
}

export async function availableLanes(signal: AbortSignal): Promise<string[]> {
  const response = await fetch(base + "/availability", { signal });
  return response.ok ? (await response.json()).lanes : [];
}

export async function executeQueued(mode: "run" | "trace", language: string, sourceCode: string,
  signal: AbortSignal, notify: (message: string) => void, setId: (id: string) => void) {
  const key = crypto.randomUUID();
  let id = "";
  let failures = 0;
  let interval = 800;
  for (;;) {
    signal.throwIfAborted();
    let response: Response | undefined;
    try {
      response = await fetch(base + "/" + (id || mode), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        credentials: "include",
        ...(id ? {} : { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
          body: JSON.stringify({ language, sourceCode }) }),
      });
    } catch { signal.throwIfAborted(); }
    if (!response || response.status >= 500 || (id && response.status === 429)) {
      if (++failures > 6) throw new Error("Connection interrupted. Check execution history before resubmitting.");
      notify("Reconnecting…");
      interval = Math.min(8000, interval * 2);
    } else {
      const row = await response.json();
      if (!response.ok) throw new Error(row.message || "Submission failed.");
      failures = 0;
      if (!id) {
        id = row.id;
        setId(id);
        notify("Queued");
      } else {
        if (row.status !== "QUEUED" && row.status !== "RUNNING") return row as ExecutionJob;
        notify(row.status === "QUEUED" ? "Queued" : "Running");
      }
      interval = Math.min(3000, interval + 200);
    }
    await new Promise<void>((resolve) => setTimeout(resolve, interval));
  }
}

export async function cancelQueued(id: string) {
  const response = await fetch(base + "/" + id, { method: "DELETE", credentials: "include", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Unable to cancel. Try again.");
}

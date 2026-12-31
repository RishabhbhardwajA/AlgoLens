import { config } from "../config/env.js";
import { Judge0Provider } from "../services/execution/judge0Provider.js";
import { RemoteJavaTraceDispatcher } from "../services/execution/javaTraceProvider.js";
import type { Adapter } from "./queue.js";

export function adapterFor(lane: string): Adapter {
  if (lane === "java-trace") {
    if (!config.ENABLE_JAVA_TRACING || !config.JAVA_TRACE_WORKER_URL) throw new Error("Missing isolated JDI endpoint");
    const trace = new RemoteJavaTraceDispatcher({ workerUrl: config.JAVA_TRACE_WORKER_URL });
    return async (_, payload, signal) => {
      const result = await trace.trace({ ...payload, signal, maxSteps: Math.min(payload.maxSteps ?? 500, 500) });
      if (result.events.length > 500 || Buffer.byteLength(JSON.stringify(result)) > 2_000_000)
        return { status: "FAILED", error: "TRACE_LIMIT" };
      if (result.success) return { status: "COMPLETED", result };
      if (result.error === "Trace size limit exceeded") return { status: "FAILED", error: "TRACE_LIMIT" };
      if (result.compilationOutput?.startsWith("Failed to invoke javac:")) throw new Error("Compiler unavailable");
      if (result.compilationOutput?.startsWith("Compilation timed out") || /timed out|timeout/i.test(result.error ?? "")) return { status: "TIMED_OUT", error: "TIME_LIMIT_EXCEEDED" };
      if (/^(Java trace worker|Java tracing is unavailable|Required JavaTracer|Failed to launch Java debugger)/i.test(result.error ?? "") && !result.compilationOutput) throw new Error("JDI unavailable");
      return { status: "FAILED", error: result.compilationOutput ? "COMPILATION_ERROR" : "RUNTIME_ERROR", result };
    };
  }
  if (!config.JUDGE0_API_URL) throw new Error("Missing isolated Judge0 endpoint");
  const runner = new Judge0Provider({ apiUrl: config.JUDGE0_API_URL, apiKey: config.JUDGE0_API_KEY, apiHost: config.JUDGE0_API_HOST });
  return async (_, payload, signal) => {
    const token = await runner.submit({ ...payload, cpuTimeLimit: payload.cpuTimeLimitSec ?? 5 }, signal);
    const result = await runner.getSubmission(token, signal);
    if (result.status === "INTERNAL_ERROR") throw new Error("Judge0 infrastructure error");
    if (Buffer.byteLength(result.stdout + result.stderr + result.compileOutput) > 65536)
      return { status: "FAILED", error: "OUTPUT_LIMIT" };
    if (result.status === "SUCCESS") return { status: "COMPLETED", result };
    return { status: result.status === "TIME_LIMIT_EXCEEDED" ? "TIMED_OUT" : "FAILED", error: result.status, result };
  };
}

import type {
  ExecutionProvider,
  ExecutionResult,
  ExecutionStatus,
  LanguageCapability,
  RunRequest,
} from "../../types/execution.js";
import { getLanguageCapabilities, resolveLanguage } from "./languageRegistry.js";

interface WandboxCompilerSpec {
  compiler: string;
  options?: string;
  fallbackPrefixes: string[];
}

const DEFAULT_WANDBOX_COMPILERS: Record<string, WandboxCompilerSpec> = {
  java: { compiler: "openjdk-jdk-22+36", fallbackPrefixes: ["openjdk-jdk-"] },
  python: { compiler: "cpython-3.13.18", fallbackPrefixes: ["cpython-3."] },
  cpp: { compiler: "gcc-13.2.0", options: "c++20", fallbackPrefixes: ["gcc-13.", "gcc-12.", "gcc-"] },
  javascript: { compiler: "nodejs-20.17.0", fallbackPrefixes: ["nodejs-20.", "nodejs-18.", "nodejs-"] },
};

const WANDBOX_API_BASE = "https://wandbox.org/api";
const RESULT_TTL_MS = 60_000;

interface WandboxCompileResponse {
  status?: string;
  signal?: string;
  compiler_output?: string;
  compiler_error?: string;
  program_output?: string;
  program_error?: string;
}

export interface WandboxProviderOptions {
  apiBaseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function normalizeJavaSourceForWandbox(sourceCode: string): string {
  // Wandbox compiles single-file Java snippets as prog.java, so top-level `public class` triggers a filename error.
  return sourceCode.replace(
    /\bpublic\s+(?=(?:(?:abstract|final)\s+)?(?:class|interface|enum|record)\b)/g,
    ""
  );
}

export class WandboxProvider implements ExecutionProvider {
  public readonly name = "Wandbox";
  private readonly apiBaseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly results = new Map<string, { result: ExecutionResult; createdAt: number }>();
  private readonly resolvedCompilerCache = new Map<string, string>();

  constructor(options?: WandboxProviderOptions) {
    this.apiBaseUrl = (options?.apiBaseUrl || WANDBOX_API_BASE).replace(/\/+$/, "");
    this.timeoutMs = options?.timeoutMs ?? 20_000;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  public listCapabilities(): LanguageCapability[] {
    return getLanguageCapabilities();
  }

  public async submit(req: RunRequest): Promise<string> {
    const langConfig = resolveLanguage(req.language);
    if (!langConfig) {
      throw new Error(`Unsupported language: '${req.language}'. Allowed: java, python, cpp, javascript.`);
    }

    const result = await this.executeRemote(langConfig.language, req);
    this.pruneExpiredResults();
    const token = `wb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    this.results.set(token, { result, createdAt: Date.now() });
    return token;
  }

  public async getSubmission(token: string): Promise<ExecutionResult> {
    const entry = this.results.get(token);
    if (!entry) {
      throw new Error(`Wandbox submission token '${token}' not found or expired.`);
    }
    this.results.delete(token);
    return entry.result;
  }

  public async runSync(req: RunRequest): Promise<ExecutionResult> {
    const token = await this.submit(req);
    return this.getSubmission(token);
  }

  private pruneExpiredResults(): void {
    const cutoff = Date.now() - RESULT_TTL_MS;
    for (const [key, entry] of this.results.entries()) {
      if (entry.createdAt < cutoff) {
        this.results.delete(key);
      }
    }
  }

  private async resolveCompilerName(language: string, spec: WandboxCompilerSpec, forceRefresh = false): Promise<string> {
    if (!forceRefresh) {
      return this.resolvedCompilerCache.get(language) || spec.compiler;
    }

    const res = await this.fetchImpl(`${this.apiBaseUrl}/list.json`, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return spec.compiler;
    }
    const compilers = (await res.json()) as Array<{ name?: string }>;
    for (const prefix of spec.fallbackPrefixes) {
      const match = compilers.find((c) => typeof c.name === "string" && c.name.startsWith(prefix));
      if (match?.name) {
        this.resolvedCompilerCache.set(language, match.name);
        return match.name;
      }
    }
    return spec.compiler;
  }

  private async invokeCompile(compiler: string, options: string | undefined, code: string, stdin?: string): Promise<Response> {
    const body: Record<string, string> = { compiler, code };
    if (options) body.options = options;
    if (stdin) body.stdin = stdin;

    return this.fetchImpl(`${this.apiBaseUrl}/compile.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }

  private async executeRemote(language: string, req: RunRequest): Promise<ExecutionResult> {
    const spec = DEFAULT_WANDBOX_COMPILERS[language];
    if (!spec) {
      throw new Error(`No Wandbox compiler configured for language '${language}'.`);
    }

    const preparedCode =
      language === "java" ? normalizeJavaSourceForWandbox(req.sourceCode || "") : req.sourceCode || "";

    const startedAt = Date.now();
    try {
      let compiler = await this.resolveCompilerName(language, spec, false);
      let response = await this.invokeCompile(compiler, spec.options, preparedCode, req.stdin);

      // Self-heal once if Wandbox rotated the pinned compiler minor version
      if (!response.ok && (response.status === 400 || response.status === 404)) {
        const refreshed = await this.resolveCompilerName(language, spec, true);
        if (refreshed !== compiler) {
          compiler = refreshed;
          response = await this.invokeCompile(compiler, spec.options, preparedCode, req.stdin);
        }
      }

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        return {
          stdout: "",
          stderr: `Remote sandbox error (${response.status}): ${errText.slice(0, 200) || response.statusText}`,
          compileOutput: "",
          status: "INTERNAL_ERROR",
          exitCode: 1,
          timeMs: Date.now() - startedAt,
          isMock: false,
        };
      }

      const data = (await response.json()) as WandboxCompileResponse;
      return mapWandboxResult(data, Date.now() - startedAt);
    } catch (err: any) {
      const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError";
      return {
        stdout: "",
        stderr: isTimeout
          ? "Execution timed out waiting for the remote sandbox."
          : `Failed to reach remote code execution sandbox: ${err?.message || "Network error"}`,
        compileOutput: "",
        status: isTimeout ? "TIME_LIMIT_EXCEEDED" : "INTERNAL_ERROR",
        exitCode: isTimeout ? 124 : 1,
        timeMs: Date.now() - startedAt,
        isMock: false,
      };
    }
  }
}

export function mapWandboxResult(data: WandboxCompileResponse, elapsedMs: number): ExecutionResult {
  const stdout = data.program_output || "";
  const stderr = data.program_error || "";
  const compileOutput = data.compiler_error || data.compiler_output || "";
  const signal = data.signal || "";
  const parsedExit = data.status !== undefined && data.status !== "" ? Number(data.status) : null;
  const exitCode = parsedExit !== null && Number.isFinite(parsedExit) ? parsedExit : null;

  let status: ExecutionStatus = "SUCCESS";
  if (/KILL|XCPU/i.test(signal)) {
    status = "TIME_LIMIT_EXCEEDED";
  } else if (compileOutput.trim().length > 0 && exitCode !== 0 && !stdout && !stderr) {
    status = "COMPILATION_ERROR";
  } else if (exitCode !== 0 || signal.length > 0) {
    status = "RUNTIME_ERROR";
  }

  return {
    stdout,
    stderr: stderr || (status === "TIME_LIMIT_EXCEEDED" ? `Process terminated (${signal || "timeout"}).` : ""),
    compileOutput,
    status,
    exitCode,
    timeMs: elapsedMs,
    isMock: false,
  };
}

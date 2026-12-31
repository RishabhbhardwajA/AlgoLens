import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { resolveLanguage } from "../services/execution/languageRegistry.js";
import { sendError } from "../utils/apiResponse.js";
import { formatZodIssues } from "./zodMiddleware.js";

const MAX_SOURCE_CODE_BYTES = 32 * 1024;
const MAX_STDIN_BYTES = 16 * 1024;

export interface ExecutionValidatedRequest extends Request {
  resolvedLanguageConfig?: NonNullable<ReturnType<typeof resolveLanguage>>;
}

const executionBodySchema = z.strictObject({
  language: z
    .string({ error: "Field 'language' is required and must be a string." })
    .trim()
    .min(1, "Field 'language' is required and must be a string.")
    .max(32, "Field 'language' cannot exceed 32 characters."),
  sourceCode: z
    .string({ error: "Field 'sourceCode' is required and cannot be empty." })
    .refine(value => !/[\0\uD800-\uDFFF]/u.test(value), "Expected Unicode text without NUL bytes.")
    .refine((value) => Buffer.byteLength(value) <= MAX_SOURCE_CODE_BYTES,
      "Source code exceeds the maximum allowed size of 32KB.")
    .refine((v) => v.trim().length > 0, "Field 'sourceCode' is required and cannot be empty."),
  stdin: z
    .string({ error: "Field 'stdin' must be a string." })
    .refine(value => !/[\0\uD800-\uDFFF]/u.test(value), "Expected Unicode text without NUL bytes.")
    .refine((value) => Buffer.byteLength(value) <= MAX_STDIN_BYTES,
      "Standard input exceeds the maximum allowed size of 16KB.")
    .optional(),
  cpuTimeLimitSec: z
    .number({ error: "cpuTimeLimitSec must be a number between 0.1 and 5." })
    .finite("cpuTimeLimitSec must be a finite number.")
    .min(0.1, "cpuTimeLimitSec must be at least 0.1 seconds.")
    .max(5, "cpuTimeLimitSec cannot exceed 5 seconds.")
    .optional(),
  memoryLimitKb: z
    .number({ error: "memoryLimitKb must be an integer between 1024 and 128000." })
    .int("memoryLimitKb must be an integer.")
    .min(1024, "memoryLimitKb must be at least 1024 KB.")
    .max(128000, "memoryLimitKb cannot exceed 128000 KB.")
    .optional(),
  maxSteps: z
    .number({ error: "maxSteps must be an integer between 1 and 2000." })
    .int("maxSteps must be an integer.")
    .min(1, "maxSteps must be at least 1.")
    .max(2000, "maxSteps cannot exceed 2000.")
    .optional(),
  timeoutMs: z
    .number({ error: "timeoutMs must be an integer between 100 and 10000." })
    .int("timeoutMs must be an integer.")
    .min(100, "timeoutMs must be at least 100 ms.")
    .max(10000, "timeoutMs cannot exceed 10000 ms.")
    .optional(),
});

export const workerTraceSchema = executionBodySchema.pick({
  sourceCode: true,
  maxSteps: true,
  timeoutMs: true,
}).extend({ language: z.literal("java").optional() });

/**
 * Shared Zod validation middleware for code execution (/run) and tracing (/trace).
 */
export function validateExecutionPayload(mode: "run" | "trace") {
  return (req: ExecutionValidatedRequest, res: Response, next: NextFunction) => {
    const rawBody = req.body !== undefined && req.body !== null ? req.body : {};
    const parsed = executionBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      const details = formatZodIssues(parsed.error.issues, "body");
      const firstError = details[0];
      const title =
        firstError.message.includes("maximum allowed size")
          ? "Payload Too Large"
          : "Validation Error";
      return sendError(res, title, firstError.message, 400, { details });
    }

    req.body = parsed.data;
    const { language } = parsed.data;

    const langConfig = resolveLanguage(language);
    if (!langConfig) {
      return sendError(
        res,
        "Unsupported Language",
        mode === "trace"
          ? `Language '${language}' is not recognized. Trace is currently available for: java.`
          : `Language '${language}' is not supported for execution. Supported languages: java, python, cpp, javascript.`,
        400
      );
    }

    if (mode === "trace" && !langConfig.supportsTrace) {
      return sendError(
        res,
        "Trace Not Supported",
        `Language '${language}' does not support Trace mode. Trace is currently supported for Java.`,
        400,
        { limitations: langConfig.limitations }
      );
    }

    req.resolvedLanguageConfig = langConfig;
    next();
  };
}

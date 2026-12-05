import { z } from "zod";
import { ALGORITHM_ID_REGEX, validateZodRequest } from "./zodMiddleware.js";

const MAX_ALGORITHM_ID_LENGTH = 80;

function algorithmIdFieldSchema(requiredMessage = "algorithmId is required.") {
  return z
    .string({ error: requiredMessage })
    .trim()
    .min(1, requiredMessage)
    .max(MAX_ALGORITHM_ID_LENGTH, `Algorithm ID cannot exceed ${MAX_ALGORITHM_ID_LENGTH} characters.`)
    .regex(ALGORITHM_ID_REGEX, "Algorithm ID contains invalid characters.");
}

const uuidParamSchema = z.object({
  id: z.string({ error: "Valid resource UUID is required." }).uuid("Valid resource UUID is required."),
});

const algorithmIdParamSchema = z.object({
  algorithmId: algorithmIdFieldSchema("A valid algorithm identifier is required."),
});

const bookmarkBodySchema = z.strictObject({
  algorithmId: algorithmIdFieldSchema("A valid algorithm identifier is required."),
});

const progressBodySchema = z.strictObject({
  algorithmId: algorithmIdFieldSchema(),
  completed: z.boolean({ error: "completed must be a boolean." }).optional(),
  quiz_score: z
    .number({ error: "quiz_score must be a number between 0 and 100." })
    .finite("quiz_score must be a number between 0 and 100.")
    .min(0, "quiz_score must be a number between 0 and 100.")
    .max(100, "quiz_score must be a number between 0 and 100.")
    .optional(),
  steps_explored: z
    .number({ error: "steps_explored must be a non-negative number." })
    .finite("steps_explored must be a non-negative number.")
    .min(0, "steps_explored must be a non-negative number.")
    .optional(),
});

const snippetBodySchema = z.strictObject({
  title: z
    .string({ error: "Snippet title is required." })
    .trim()
    .min(1, "Snippet title is required.")
    .max(100, "Snippet title cannot exceed 100 characters."),
  code: z
    .string({ error: "Code content cannot be empty." })
    .max(50000, "Code content cannot exceed 50,000 characters.")
    .refine((v) => v.trim().length > 0, "Code content cannot be empty."),
  input_data: z
    .string({ error: "Input data must be a string." })
    .max(10000, "Input data cannot exceed 10,000 characters.")
    .optional(),
  algorithm_category: z
    .string({ error: "algorithm_category must be a string." })
    .max(60, "algorithm_category cannot exceed 60 characters.")
    .optional(),
});

const challengeAttemptBodySchema = z.strictObject({
  algorithmId: algorithmIdFieldSchema(),
  stepIndex: z
    .number({ error: "stepIndex must be a non-negative integer." })
    .finite("stepIndex must be a non-negative integer.")
    .min(0, "stepIndex must be a non-negative integer."),
  challengeType: z
    .string({ error: "challengeType is required." })
    .trim()
    .min(1, "challengeType is required.")
    .max(80, "challengeType cannot exceed 80 characters."),
  selectedOption: z
    .string({ error: "selectedOption is required." })
    .max(500, "selectedOption cannot exceed 500 characters."),
  correctOption: z
    .string({ error: "correctOption is required." })
    .max(500, "correctOption cannot exceed 500 characters."),
  isCorrect: z.boolean({ error: "isCorrect must be a boolean." }),
  xpEarned: z
    .number({ error: "xpEarned must be a non-negative number." })
    .finite("xpEarned must be a non-negative number.")
    .min(0, "xpEarned must be a non-negative number.")
    .max(10000, "xpEarned cannot exceed 10,000.")
    .optional(),
});

const traceBookmarkBodySchema = z
  .strictObject({
    algorithmId: algorithmIdFieldSchema(),
    stepIndex: z
      .number({ error: "stepIndex must be a non-negative number." })
      .finite("stepIndex must be a non-negative number.")
      .min(0, "stepIndex must be a non-negative number."),
    stepSnapshot: z.union([
      z.string().min(1, "stepSnapshot payload is required."),
      z.looseObject({}),
      z.array(z.unknown()),
    ], { error: "stepSnapshot payload is required." }),
    note: z
      .string({ error: "Bookmark note must be a string." })
      .max(500, "Bookmark note cannot exceed 500 characters.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    try {
      const serialized =
        typeof data.stepSnapshot === "string"
          ? data.stepSnapshot
          : JSON.stringify(data.stepSnapshot);
      if (serialized.length > 50000) {
        ctx.addIssue({
          code: "custom",
          path: ["stepSnapshot"],
          message: "stepSnapshot payload cannot exceed 50,000 characters.",
        });
      }
    } catch {
      ctx.addIssue({
        code: "custom",
        path: ["stepSnapshot"],
        message: "stepSnapshot payload is not serializable.",
      });
    }
  });

const customTestCaseBodySchema = z
  .strictObject({
    algorithmId: algorithmIdFieldSchema(),
    title: z
      .string({ error: "Test case title is required." })
      .trim()
      .min(1, "Test case title is required.")
      .max(120, "Title cannot exceed 120 characters."),
    input: z.string({ error: "input must be a string." }).optional(),
    inputPayload: z.unknown().optional(),
    adversarialReason: z
      .string({ error: "adversarialReason must be a string." })
      .max(500, "adversarialReason must be <= 500 chars.")
      .optional(),
    expectedBehavior: z
      .string({ error: "expectedBehavior must be a string." })
      .max(500, "expectedBehavior must be <= 500 chars.")
      .optional(),
    source: z.enum(["user", "gemini"], { error: "source must be 'user' or 'gemini'." }).optional(),
  })
  .superRefine((data, ctx) => {
    const hasRaw = typeof data.input === "string" && data.input.trim().length > 0;
    const hasPayload = data.inputPayload !== undefined && data.inputPayload !== null;
    if (!hasRaw && !hasPayload) {
      ctx.addIssue({
        code: "custom",
        path: ["input"],
        message: "Either 'input' or 'inputPayload' is required.",
      });
      return;
    }
    try {
      const serialized = hasRaw ? String(data.input) : JSON.stringify(data.inputPayload);
      if (serialized.length > 15000) {
        ctx.addIssue({
          code: "custom",
          path: ["input"],
          message: "Test case input cannot exceed 15,000 characters.",
        });
      }
    } catch {
      ctx.addIssue({
        code: "custom",
        path: ["inputPayload"],
        message: "inputPayload is not serializable.",
      });
    }
  });

const customTestCaseQuerySchema = z.strictObject({
  algorithmId: algorithmIdFieldSchema().optional(),
});

export const validateBookmark = validateZodRequest({ body: bookmarkBodySchema });
export const validateAlgorithmIdParam = validateZodRequest({ params: algorithmIdParamSchema });
export const validateUuidParam = validateZodRequest({ params: uuidParamSchema });
export const validateProgress = validateZodRequest({ body: progressBodySchema });
export const validateSnippet = validateZodRequest({ body: snippetBodySchema });
export const validateChallengeAttempt = validateZodRequest({ body: challengeAttemptBodySchema });
export const validateTraceBookmark = validateZodRequest({ body: traceBookmarkBodySchema });
export const validateCustomTestCase = validateZodRequest({ body: customTestCaseBodySchema });
export const validateCustomTestCaseQuery = validateZodRequest({ query: customTestCaseQuerySchema });

import { z } from "zod";
import { validateZodRequest } from "./zodMiddleware.js";

const MAX_ALGORITHM_ID_LENGTH = 100;
const MAX_CODE_LENGTH = 20000;
const MAX_QUERY_LENGTH = 1000;
const MAX_STEP_BYTES = 32768;
const MAX_CATEGORY_LENGTH = 100;
const MAX_DEFAULT_INPUT_LENGTH = 5000;

const requiredAlgorithmId = z
  .string({ error: "algorithmId is required." })
  .trim()
  .min(1, "algorithmId is required.")
  .max(MAX_ALGORITHM_ID_LENGTH, `algorithmId cannot exceed ${MAX_ALGORITHM_ID_LENGTH} characters.`);

const tutorStepSchema = z
  .looseObject({
    line: z
      .number({ error: "A valid trace step snapshot with 'line' is required." })
      .finite("A valid trace step snapshot with 'line' is required."),
  })
  .superRefine((step, ctx) => {
    try {
      if (JSON.stringify(step).length > MAX_STEP_BYTES) {
        ctx.addIssue({
          code: "custom",
          path: ["step"],
          message: `Trace step payload cannot exceed ${MAX_STEP_BYTES} bytes.`,
        });
      }
    } catch {
      ctx.addIssue({
        code: "custom",
        path: ["step"],
        message: "Trace step payload is not serializable.",
      });
    }
  });

const tutorBodySchema = z.strictObject({
  algorithmId: requiredAlgorithmId,
  code: z
    .string({ error: "code must be a string." })
    .max(MAX_CODE_LENGTH, `code cannot exceed ${MAX_CODE_LENGTH} characters.`)
    .optional(),
  userQuery: z
    .string({ error: "userQuery must be a string." })
    .max(MAX_QUERY_LENGTH, `userQuery cannot exceed ${MAX_QUERY_LENGTH} characters.`)
    .optional(),
  hintLevel: z
    .union([z.literal(1), z.literal(2), z.literal(3)], {
      error: "hintLevel must be 1, 2, or 3.",
    })
    .optional(),
  step: tutorStepSchema,
});

const edgeCaseBodySchema = z.strictObject({
  algorithmId: requiredAlgorithmId,
  algorithmCategory: z
    .string({ error: "algorithmCategory must be a string." })
    .max(MAX_CATEGORY_LENGTH, `algorithmCategory cannot exceed ${MAX_CATEGORY_LENGTH} characters.`)
    .optional(),
  code: z
    .string({ error: "code must be a string." })
    .max(MAX_CODE_LENGTH, `code cannot exceed ${MAX_CODE_LENGTH} characters.`)
    .optional(),
  defaultInput: z
    .string({ error: "defaultInput must be a string." })
    .max(
      MAX_DEFAULT_INPUT_LENGTH,
      `defaultInput cannot exceed ${MAX_DEFAULT_INPUT_LENGTH} characters.`
    )
    .optional(),
});

const historyQuerySchema = z.strictObject({
  algorithmId: requiredAlgorithmId.optional(),
  kind: z.enum(["tutor", "edge_cases"], { error: "kind must be 'tutor' or 'edge_cases'." }).optional(),
  limit: z
    .string()
    .regex(/^\d+$/, "limit must be a positive integer.")
    .refine((v) => {
      const n = Number.parseInt(v, 10);
      return n >= 1 && n <= 100;
    }, "limit must be between 1 and 100.")
    .optional(),
});

const historyIdParamSchema = z.object({
  id: z.string({ error: "Valid history entry UUID is required." }).uuid("Valid history entry UUID is required."),
});

export const validateTutorRequest = validateZodRequest({ body: tutorBodySchema });
export const validateEdgeCaseRequest = validateZodRequest({ body: edgeCaseBodySchema });
export const validateGeminiHistoryQuery = validateZodRequest({ query: historyQuerySchema });
export const validateGeminiHistoryIdParam = validateZodRequest({ params: historyIdParamSchema });

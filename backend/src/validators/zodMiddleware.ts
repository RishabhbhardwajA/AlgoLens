import type { Request, Response, NextFunction } from "express";
import { z, type ZodType } from "zod";

export interface ValidationErrorDetail {
  field: string;
  message: string;
}

export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const URL_REGEX = /^https?:\/\/.+$/;
export const ALGORITHM_ID_REGEX = /^[a-zA-Z0-9-_]+$/;

export function formatZodIssues(
  issues: readonly z.core.$ZodIssue[],
  fallbackField = "body"
): ValidationErrorDetail[] {
  return issues.map((issue) => {
    const unrecognizedKeys = (issue as { keys?: unknown }).keys;
    const field =
      issue.path.length > 0
        ? issue.path.map(String).join(".")
        : Array.isArray(unrecognizedKeys) && unrecognizedKeys.length > 0
        ? unrecognizedKeys.map(String).join(", ")
        : fallbackField;

    return {
      field,
      message: issue.message,
    };
  });
}

export function validateZodRequest(schemas: {
  body?: ZodType<unknown>;
  params?: ZodType<unknown>;
  query?: ZodType<unknown>;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const errors: ValidationErrorDetail[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params ?? {});
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues, "params"));
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query ?? {});
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues, "query"));
      }
    }

    if (schemas.body) {
      const rawBody =
        req.body !== undefined && req.body !== null ? req.body : {};
      const result = schemas.body.safeParse(rawBody);
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues, "body"));
      } else {
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        error: "Validation Error",
        message: errors[0].message,
        details: errors,
      });
    }

    next();
  };
}

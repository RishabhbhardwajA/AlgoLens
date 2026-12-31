import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  EMAIL_REGEX,
  URL_REGEX,
  type ValidationErrorDetail,
  validateZodRequest,
} from "./zodMiddleware.js";

export type { ValidationErrorDetail };
export { EMAIL_REGEX, URL_REGEX };

export function createValidator(
  validatorFn: (req: Request) => ValidationErrorDetail[] | Promise<ValidationErrorDetail[]>
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const errors = await validatorFn(req);
      if (errors.length > 0) {
        return res.status(400).json({
          error: "Validation Error",
          message: errors[0].message,
          details: errors,
        });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

const emailSchema = (requiredMsg = "Please provide a valid email address.") =>
  z
    .string({ error: requiredMsg })
    .trim()
    .min(1, requiredMsg)
    .max(254, "Email address cannot exceed 254 characters.")
    .regex(EMAIL_REGEX, requiredMsg);

function strongPasswordSchema(fieldLabel: string) {
  return z
    .string({ error: `${fieldLabel} is required.` })
    .min(8, `${fieldLabel} must be at least 8 characters long.`)
    .refine((val) => Buffer.byteLength(val, "utf8") <= 72, `${fieldLabel} cannot exceed 72 UTF-8 bytes.`)
    .refine(
      (val) => /[A-Za-z]/.test(val) && /[0-9]/.test(val),
      `${fieldLabel} must contain at least one letter and one number.`
    );
}

const registerSchema = z
  .strictObject({
    name: z
      .string({ error: "Name must be at least 2 characters long." })
      .trim()
      .min(2, "Name must be at least 2 characters long.")
      .max(60, "Name cannot exceed 60 characters."),
    email: emailSchema("Please provide a valid email address (e.g., student@university.edu)."),
    password: strongPasswordSchema("Password"),
    confirmPassword: z.string({ error: "Passwords do not match." }),
  })
  .superRefine((data, ctx) => {
    if (data.confirmPassword !== data.password) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match.",
      });
    }
  });

const verifyOtpSchema = z.strictObject({
  email: emailSchema("Please provide a valid email address."),
  otp: z
    .string({ error: "Please enter the valid 6-digit verification code." })
    .trim()
    .regex(/^\d{6}$/, "Please enter the valid 6-digit verification code."),
});

const resendOtpSchema = z.strictObject({
  email: emailSchema("Please provide a valid email address."),
});

const loginSchema = z.strictObject({
  email: z
    .string({ error: "Email address is required." })
    .trim()
    .min(1, "Email address is required.")
    .max(254, "Please provide a valid email address.")
    .regex(EMAIL_REGEX, "Please provide a valid email address."),
  password: z
    .string({ error: "Password is required." })
    .min(1, "Password is required.")
    .max(128, "Password cannot exceed 128 characters."),
});

const profileUpdateSchema = z.strictObject({
  name: z
    .string({ error: "Name must be at least 2 characters long." })
    .trim()
    .min(2, "Name must be at least 2 characters long.")
    .max(60, "Name cannot exceed 60 characters.")
    .optional(),
  bio: z
    .string({ error: "Bio must be a string." })
    .max(300, "Bio cannot exceed 300 characters.")
    .optional(),
  avatar_url: z
    .string({ error: "Avatar URL must be a string." })
    .refine(
      (val) => val === "" || (val.length <= 500 && URL_REGEX.test(val.trim())),
      "Avatar must be a valid HTTP or HTTPS image URL."
    )
    .optional(),
});

const changePasswordSchema = z
  .strictObject({
    currentPassword: z
      .string({ error: "Current password is required." })
      .min(1, "Current password is required.")
      .max(128, "Current password cannot exceed 128 characters."),
    newPassword: strongPasswordSchema("New password"),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "New password cannot be the same as the current password.",
      });
    }
  });

const forgotPasswordSchema = z.strictObject({
  email: emailSchema("A valid email address is required."),
});

const resetPasswordSchema = z.strictObject({
  token: z
    .string({ error: "Password reset token is required." })
    .trim()
    .min(1, "Password reset token is required.")
    .max(256, "Password reset token is invalid."),
  newPassword: strongPasswordSchema("New password"),
});

export const validateRegister = validateZodRequest({ body: registerSchema });
export const validateVerifyOtp = validateZodRequest({ body: verifyOtpSchema });
export const validateResendOtp = validateZodRequest({ body: resendOtpSchema });
export const validateLogin = validateZodRequest({ body: loginSchema });
export const validateProfileUpdate = validateZodRequest({ body: profileUpdateSchema });
export const validateChangePassword = validateZodRequest({ body: changePasswordSchema });
export const validateForgotPassword = validateZodRequest({ body: forgotPasswordSchema });
export const validateResetPassword = validateZodRequest({ body: resetPasswordSchema });

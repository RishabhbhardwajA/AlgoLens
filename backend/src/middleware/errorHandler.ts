import type { Request, Response, NextFunction } from "express";

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (res.headersSent) {
    return _next(err);
  }

  if (!err) {
    return res.status(500).json({
      error: "InternalServerError",
      message: "An unexpected error occurred. Please try again later.",
    });
  }

  if (err.type === "entity.too.large" || err.status === 413) {
    const limitKb = typeof err.limit === "number" ? Math.max(1, Math.round(err.limit / 1024)) : 256;
    return res.status(413).json({
      error: "PayloadTooLarge",
      message: `Request payload exceeds the maximum permitted server size (${limitKb} KB).`,
    });
  }

  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({
      error: "Bad Request",
      message: "Malformed JSON payload in request body.",
    });
  }

  if (
    err.code === "SQLITE_BUSY" ||
    (typeof err.message === "string" && err.message.includes("database is locked"))
  ) {
    return res.status(503).json({
      error: "ServiceUnavailable",
      message: "The server is experiencing high load. Please retry in a few seconds.",
    });
  }

  if (err.name === "ValidationError" || err.name === "AuthServiceError" || err.name === "EmailDeliveryError") {
    return res.status(err.statusCode || 400).json({
      error: err.name,
      message: err.message,
      details: err.details || [],
    });
  }

  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({
      error: "Unauthorized",
      message: "Invalid token signature. Please log in again.",
    });
  }

  if (err.name === "TokenExpiredError") {
    return res.status(401).json({
      error: "Unauthorized",
      message: "Session token has expired. Please log in again.",
    });
  }

  if (
    err.code === "23505" ||
    (typeof err.message === "string" && err.message.includes("UNIQUE constraint failed"))
  ) {
    return res.status(409).json({
      error: "Conflict",
      message: "A record with this unique identifier or email already exists.",
    });
  }

  if (err.code === "22P02") {
    return res.status(400).json({
      error: "Bad Request",
      message: "Invalid identifier or input format.",
    });
  }

  if (
    err.code === "57014" ||
    err.code === "53300" ||
    (typeof err.code === "string" && err.code.startsWith("08"))
  ) {
    return res.status(503).json({
      error: "ServiceUnavailable",
      message: "Database connection is temporarily busy or unavailable. Please retry.",
    });
  }

  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  const isProd = process.env.NODE_ENV === "production";

  if (isProd) {
    console.error(JSON.stringify({
      event: "http_unhandled_error",
      requestId: res.getHeader("X-Request-ID"),
      status,
    }));
    return res.status(status).json({
      error: status >= 500 ? "InternalServerError" : "InvalidRequest",
      message: status >= 500 ? "An unexpected error occurred. Please try again later." : "The request could not be processed.",
    });
  }
  console.error("[ServerError Unhandled]:", err);
  return res.status(status).json({
    error: err.name || "InternalServerError",
    message: err.message,
    stack: err.stack,
  });
}

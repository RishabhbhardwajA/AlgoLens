import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";
import { recordRequest } from "../jobs/metrics.js";

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = performance.now();
  const requestId = randomUUID();
  res.setHeader("X-Request-ID", requestId);

  res.on("finish", () => {
    if (req.path.startsWith("/api/")) recordRequest(res.statusCode, (performance.now() - start) / 1000);
    if (process.env.NODE_ENV !== "test") {
      console.log(JSON.stringify({
        event: "http_request",
        time: new Date().toISOString(),
        requestId,
        method: req.method,
        route: typeof req.route?.path === "string" ? req.route.path : undefined,
        status: res.statusCode,
        durationMs: Number((performance.now() - start).toFixed(2)),
      }));
    }
  });

  next();
}

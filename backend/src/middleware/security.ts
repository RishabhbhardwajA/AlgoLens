import type { Request, Response, NextFunction } from "express";
import helmet from "helmet";

const IS_PROD = process.env.NODE_ENV === "production";

export const workerContentSecurityPolicy =
  "default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; worker-src 'none'";

const CONNECT_SOURCES = IS_PROD
  ? ["'self'", "https://cdn.jsdelivr.net"]
  : [
      "'self'",
      "http://localhost:5000",
      "http://127.0.0.1:5000",
      "ws://localhost:5173",
      "http://localhost:5173",
      "https://cdn.jsdelivr.net",
    ];

const helmetMiddleware = helmet({
  xContentTypeOptions: true,
  frameguard: { action: "deny" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  strictTransportSecurity: IS_PROD ? { maxAge: 31536000, includeSubDomains: true } : false,
  // Preserve window.opener for cross-origin Google OAuth popup callback communication
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "same-site" },
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      "default-src": ["'self'"],
      "script-src": [
        "'self'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        "blob:",
        "https://cdn.jsdelivr.net",
        "https://cdnjs.cloudflare.com",
      ],
      "worker-src": ["'self'", "blob:"],
      "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdn.jsdelivr.net"],
      "font-src": ["'self'", "https://fonts.gstatic.com", "data:", "https://cdn.jsdelivr.net"],
      "img-src": ["'self'", "data:", "blob:", "https://lh3.googleusercontent.com", "https:"],
      "connect-src": CONNECT_SOURCES,
      "frame-ancestors": ["'none'"],
      "base-uri": ["'self'"],
      "form-action": ["'self'"],
      "object-src": ["'none'"],
      upgradeInsecureRequests: null,
    },
  },
});

export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  helmetMiddleware(req, res, (err?: unknown) => {
    if (err) {
      return next(err);
    }
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  });
}

const RAW_OBJECT_FIELDS = new Set(["step", "stepSnapshot", "inputPayload"]);
const MAX_CLEAN_DEPTH = 20;

export function sanitizeBody(req: Request, _res: Response, next: NextFunction) {
  if (req.body && typeof req.body === "object") {
    cleanObject(req.body, 0, false);
  }
  next();
}

function cleanObject(obj: any, depth: number, insideRawPayload: boolean): void {
  if (depth > MAX_CLEAN_DEPTH || obj === null || typeof obj !== "object") {
    return;
  }

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (typeof obj[i] === "string" && obj[i].includes("\0")) {
        obj[i] = obj[i].replace(/\0/g, "");
      } else if (typeof obj[i] === "object" && obj[i] !== null) {
        cleanObject(obj[i], depth + 1, insideRawPayload);
      }
    }
    return;
  }

  for (const key of Object.keys(obj)) {
    const isOperatorKey = !insideRawPayload && key.startsWith("$");
    if (
      key === "__proto__" ||
      key === "constructor" ||
      key === "prototype" ||
      isOperatorKey ||
      key.includes("\0")
    ) {
      delete obj[key];
      continue;
    }

    const val = obj[key];
    if (typeof val === "string" && val.includes("\0") && key !== "sourceCode" && key !== "stdin") {
      obj[key] = val.replace(/\0/g, "");
    } else if (typeof val === "object" && val !== null) {
      cleanObject(val, depth + 1, insideRawPayload || RAW_OBJECT_FIELDS.has(key));
    }
  }
}

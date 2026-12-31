import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import passport from "./config/passport.js";
import routes, { databaseReadiness } from "./routes/index.js";
import seoRoutes from "./seo/seoRoutes.js";
import { resolvePageSeo, injectSeoIntoHtml } from "./seo/htmlInjector.js";
import { config } from "./config/env.js";
import { apiLimiter } from "./middleware/rateLimiter.js";
import { securityHeaders, sanitizeBody, workerContentSecurityPolicy } from "./middleware/security.js";
import { requestLogger } from "./middleware/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { metrics } from "./jobs/metrics.js";

export const app = express();
const configuredTrustProxy = process.env.TRUST_PROXY?.trim();
app.set("trust proxy", configuredTrustProxy
  ? (/^\d+$/.test(configuredTrustProxy) ? Number(configuredTrustProxy) : configuredTrustProxy)
  : (config.isProduction ? 1 : false));
app.disable("x-powered-by");

// Security and Logging
app.use(securityHeaders);
app.use(requestLogger);
app.get("/metrics", metrics);

// CORS
const allowedOrigins = new Set([new URL(config.CLIENT_URL).origin, new URL(config.PUBLIC_APP_URL).origin]);

function isAllowedOrigin(origin: string): boolean {
  return allowedOrigins.has(origin) ||
    (!config.isProduction && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
}

app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || isAllowedOrigin(origin));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    maxAge: 600,
  })
);

app.get("/api/live", (_req, res) => res.json({ status: "ok" }));
app.get("/api/health", databaseReadiness);
app.use("/api", apiLimiter, (req, res, next) => {
  const origin = req.get("Origin");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({ error: "Forbidden", message: "Request origin is not allowed." });
  }
  next();
});

// Scoped Body Parsing & Sanitization:
// Keep 256kb limit for code execution, saved snippets, and AI trace/edge-case payloads,
// while enforcing a strict 10kb limit on /api/auth and general lightweight routes.
const largeJsonParser = express.json({ limit: "256kb" });
const largeUrlEncodedParser = express.urlencoded({ extended: true, limit: "256kb" });
const standardJsonParser = express.json({ limit: "10kb" });
const standardUrlEncodedParser = express.urlencoded({ extended: true, limit: "10kb" });

app.use(["/api/execution", "/api/user/snippets", "/api/gemini"], largeJsonParser, largeUrlEncodedParser);
app.use(standardJsonParser);
app.use(standardUrlEncodedParser);
app.use(sanitizeBody);

// Passport Auth
app.use(passport.initialize());

// Mount API & Crawl Metadata Routes
app.use("/api", routes);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "NotFound", message: "API route not found." });
});
app.use("/", seoRoutes);

// Production Static Asset & SEO-Injected SPA Fallback Configuration
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDist = path.resolve(__dirname, "../../frontend/dist");

if (fs.existsSync(frontendDist)) {
  app.use(
    express.static(frontendDist, {
      index: false,
      maxAge: "1d",
      setHeaders(res, filePath) {
        if (/^customCodeWorker-[\w-]+\.js$/.test(path.basename(filePath))) {
          res.setHeader("Content-Security-Policy", workerContentSecurityPolicy);
        }
        if (path.dirname(filePath) === path.join(frontendDist, "assets") &&
            /-[\w-]{8}\.[a-z0-9]+$/i.test(path.basename(filePath))) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          return;
        }
        if (/\.(png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(filePath)) {
          res.setHeader("Cache-Control", "public, max-age=86400");
        }
      },
    })
  );

  const templatePath = path.join(frontendDist, "index.html");
  let cachedIndexHtml: string | null = null;

  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return next();
    }

    if (!cachedIndexHtml && fs.existsSync(templatePath)) {
      cachedIndexHtml = fs.readFileSync(templatePath, "utf-8");
    }

    if (!cachedIndexHtml) {
      return next();
    }

    const seo = resolvePageSeo(req);
    const html = injectSeoIntoHtml(cachedIndexHtml, seo);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    return res.status(seo.statusCode).send(html);
  });
}

app.use(errorHandler);

export default app;

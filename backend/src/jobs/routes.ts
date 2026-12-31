import { randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { runLimiter, traceLimiter } from "../middleware/rateLimiter.js";
import type { AuthenticatedRequest } from "../types/index.js";
import { validateExecutionPayload, type ExecutionValidatedRequest } from "../validators/executionValidators.js";
import { kick, lanes, online } from "./queue.js";
import { cancel, publicFields, submit } from "./store.js";

export const jobs = Router();
const owner = (req: Request) => (req as AuthenticatedRequest).user!.id;
jobs.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); next(); });
jobs.get("/availability", async (_req, res) => {
  const live = await Promise.all(lanes.map(async lane => await online(lane).catch(() => false) ? lane : null));
  res.json({ lanes: live.filter(Boolean) });
});
jobs.use(requireAuth);
for (const mode of ["run", "trace"] as const) {
  jobs.post("/" + mode, mode === "run" ? runLimiter : traceLimiter, validateExecutionPayload(mode),
    async (req: ExecutionValidatedRequest, res) => {
      const language = req.resolvedLanguageConfig!.language;
      const key = req.get("Idempotency-Key") ?? randomUUID();
      if (!z.uuid().safeParse(key).success) return res.status(400).json({ message: "Expected a UUID submission key." });
      if (!await online(language + "-" + mode).catch(() => false))
        return res.status(503).set("Retry-After", "5").json({ message: "Execution worker unavailable." });
      const response = await submit(owner(req), key, String(res.getHeader("X-Request-ID")), mode, { ...req.body, language });
      if (response.error !== undefined) {
        if (response.error !== 409) res.set("Retry-After", "5");
        return res.status(response.error).json({ message: response.error === 409 ? "Submission key already used." : "Queue limit reached." });
      }
      kick();
      return res.status(202).json(response);
    });
}
jobs.get("/", async (req, res) => {
  const page = z.strictObject({ limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(100000).default(0) }).safeParse(req.query);
  if (!page.success) return res.status(400).json({ message: "Invalid pagination." });
  const result = await (await getDb()).execute(sql`SELECT ${publicFields} FROM executions
    WHERE user_id=${owner(req)} ORDER BY submitted DESC,id DESC LIMIT ${page.data.limit} OFFSET ${page.data.offset}`);
  res.json(result.rows);
});
jobs.route("/:id").get(read).delete(read);
async function read(req: Request, res: import("express").Response) {
  const id = req.params.id;
  if (!z.uuid().safeParse(id).success) return res.status(400).json({ message: "Invalid execution ID." });
  if (req.method === "DELETE") await cancel(owner(req), String(id));
  const result = await (await getDb()).execute(sql`SELECT ${publicFields},result FROM executions WHERE id=${id} AND user_id=${owner(req)}`);
  if (!result.rows.length) return res.status(404).json({ message: "Execution not found." });
  res.json(result.rows[0]);
}

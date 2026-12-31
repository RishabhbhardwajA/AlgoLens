import { Router, type Request, type Response } from "express";
import authRoutes from "./authRoutes.js";
import userRoutes from "./userRoutes.js";
import executionRoutes from "./executionRoutes.js";
import geminiRoutes from "./geminiRoutes.js";
import { checkDatabaseHealth } from "../db/connection.js";

const router = Router();

export async function databaseReadiness(_req: Request, res: Response) {
  const dbHealth = await checkDatabaseHealth();
  res.status(dbHealth.ok ? 200 : 503).json({
    status: dbHealth.ok ? "ok" : "degraded",
    service: "AlgoScope Modular API",
    database: {
      connected: dbHealth.ok,
      driver: dbHealth.driver,
    },
    security: "OWASP-compliant headers, rate-limiting & bcrypt/JWT active",
    timestamp: new Date().toISOString(),
  });
}

router.use("/auth", authRoutes);
router.use("/user", userRoutes);
router.use("/execution", executionRoutes);
router.use("/gemini", geminiRoutes);

export default router;

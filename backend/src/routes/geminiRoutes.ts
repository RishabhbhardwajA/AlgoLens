import { Router } from "express";
import { geminiController } from "../controllers/geminiController.js";
import { requireAuth } from "../middleware/auth.js";
import { geminiLimiter, geminiHourlyLimiter, userWriteLimiter } from "../middleware/rateLimiter.js";
import {
  validateTutorRequest,
  validateEdgeCaseRequest,
  validateGeminiHistoryQuery,
  validateGeminiHistoryIdParam,
} from "../validators/geminiValidators.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/tutor",
  geminiLimiter,
  geminiHourlyLimiter,
  validateTutorRequest,
  geminiController.askTutor
);
router.post(
  "/edge-cases",
  geminiLimiter,
  geminiHourlyLimiter,
  validateEdgeCaseRequest,
  geminiController.generateEdgeCases
);

router.get("/history", validateGeminiHistoryQuery, geminiController.getHistory);
router.delete("/history/:id", userWriteLimiter, validateGeminiHistoryIdParam, geminiController.deleteHistory);

export default router;

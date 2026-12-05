import type { Request, Response, NextFunction } from "express";
import { geminiService } from "../services/geminiService.js";
import { sendSuccess } from "../utils/apiResponse.js";
import type { AuthenticatedRequest } from "../types/index.js";

export const geminiController = {
  async askTutor(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const { algorithmId, code, step, userQuery, hintLevel } = req.body;
      const result = await geminiService.askSocraticTutor({
        userId: authReq.user?.id,
        algorithmId,
        code,
        step,
        userQuery,
        hintLevel,
      });
      return sendSuccess(res, { tutor: result });
    } catch (err) {
      return next(err);
    }
  },

  async generateEdgeCases(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const { algorithmId, algorithmCategory, code, defaultInput } = req.body;
      const result = await geminiService.generateAdversarialEdgeCases({
        userId: authReq.user?.id,
        algorithmId,
        algorithmCategory,
        code,
        defaultInput,
      });
      return sendSuccess(res, { ...result });
    } catch (err) {
      return next(err);
    }
  },

  async getHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const algorithmId =
        typeof req.query.algorithmId === "string" ? req.query.algorithmId : undefined;
      const rawKind = req.query.kind;
      const kind =
        rawKind === "tutor" || rawKind === "edge_cases" ? rawKind : undefined;
      const parsedLimit =
        typeof req.query.limit === "string" ? parseInt(req.query.limit, 10) : undefined;
      const limit = parsedLimit && Number.isFinite(parsedLimit) ? parsedLimit : undefined;

      const history = await geminiService.getHistory(authReq.user!.id, {
        algorithmId,
        kind,
        limit,
      });
      return sendSuccess(res, { history });
    } catch (err) {
      return next(err);
    }
  },

  async deleteHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!id) {
        return res
          .status(400)
          .json({ error: "Validation Error", message: "History entry ID is required." });
      }
      const deleted = await geminiService.deleteHistory(authReq.user!.id, id);
      if (!deleted) {
        return res.status(404).json({ error: "Not Found", message: "History entry not found." });
      }
      return sendSuccess(res, { message: "History entry removed." });
    } catch (err) {
      return next(err);
    }
  },
};

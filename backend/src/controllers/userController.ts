import type { Request, Response, NextFunction } from "express";
import { userService } from "../services/userService.js";
import { sanitizeString } from "../utils/sanitizer.js";
import type { AuthenticatedRequest } from "../types/index.js";

export const userController = {
  async getBookmarks(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const bookmarks = await userService.getBookmarks(authReq.user!.id);
      return res.json({ success: true, bookmarks });
    } catch (err) {
      return next(err);
    }
  },

  async addBookmark(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const { algorithmId } = req.body;
      const bookmarks = await userService.addBookmark(authReq.user!.id, algorithmId.trim());
      return res.json({ success: true, message: "Algorithm bookmarked.", bookmarks });
    } catch (err) {
      return next(err);
    }
  },

  async removeBookmark(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const rawId = req.params.algorithmId;
      const algorithmId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!algorithmId) {
        return res
          .status(400)
          .json({ error: "Validation Error", message: "algorithmId is required." });
      }
      const bookmarks = await userService.removeBookmark(authReq.user!.id, algorithmId);
      return res.json({ success: true, message: "Bookmark removed.", bookmarks });
    } catch (err) {
      return next(err);
    }
  },

  async getProgress(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const progress = await userService.getProgress(authReq.user!.id);
      return res.json({ success: true, progress });
    } catch (err) {
      return next(err);
    }
  },

  async recordProgress(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const { algorithmId, completed, quiz_score, steps_explored } = req.body;
      const record = await userService.recordProgress(authReq.user!.id, algorithmId.trim(), {
        completed,
        quiz_score,
        steps_explored,
      });
      return res.json({ success: true, message: "Progress recorded.", record });
    } catch (err) {
      return next(err);
    }
  },

  async getSnippets(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const snippets = await userService.getSnippets(authReq.user!.id);
      return res.json({ success: true, snippets });
    } catch (err) {
      return next(err);
    }
  },

  async saveSnippet(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const { title, code, input_data, algorithm_category } = req.body;
      const snippet = await userService.saveSnippet(authReq.user!.id, {
        title: sanitizeString(title),
        code,
        input_data: input_data || "",
        algorithm_category: sanitizeString(algorithm_category || "custom"),
      });
      return res
        .status(201)
        .json({ success: true, message: "Snippet saved successfully.", snippet });
    } catch (err) {
      return next(err);
    }
  },

  async deleteSnippet(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!id) {
        return res
          .status(400)
          .json({ error: "Validation Error", message: "Snippet ID is required." });
      }
      const deleted = await userService.deleteSnippet(authReq.user!.id, id);
      if (!deleted) {
        return res
          .status(404)
          .json({ error: "Not Found", message: "Snippet not found or unauthorized." });
      }
      return res.json({ success: true, message: "Snippet deleted successfully." });
    } catch (err) {
      return next(err);
    }
  },

  async recordChallengeAttempt(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const {
        algorithmId,
        stepIndex,
        challengeType,
        selectedOption,
        correctOption,
        isCorrect,
        xpEarned,
      } = req.body;
      const attempt = await userService.recordChallengeAttempt(authReq.user!.id, {
        algorithmId: sanitizeString(algorithmId),
        stepIndex,
        challengeType: sanitizeString(challengeType),
        selectedOption: sanitizeString(selectedOption),
        correctOption: sanitizeString(correctOption),
        isCorrect: Boolean(isCorrect),
        xpEarned: typeof xpEarned === "number" ? Math.max(0, xpEarned) : 0,
      });
      const stats = await userService.getChallengeStats(authReq.user!.id);
      return res.status(201).json({ success: true, attempt, stats });
    } catch (err) {
      return next(err);
    }
  },

  async getChallengeStats(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const stats = await userService.getChallengeStats(authReq.user!.id);
      return res.json({ success: true, stats });
    } catch (err) {
      return next(err);
    }
  },

  async getWeakTopics(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const weakTopics = await userService.getWeakTopicsAnalytics(authReq.user!.id);
      return res.json({ success: true, weakTopics });
    } catch (err) {
      return next(err);
    }
  },

  async getTraceBookmarks(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const traceBookmarks = await userService.getTraceBookmarks(authReq.user!.id);
      return res.json({ success: true, traceBookmarks });
    } catch (err) {
      return next(err);
    }
  },

  async addTraceBookmark(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const { algorithmId, stepIndex, stepSnapshot, note } = req.body;
      const serializedSnapshot =
        typeof stepSnapshot === "string" ? stepSnapshot : JSON.stringify(stepSnapshot);
      const bookmark = await userService.addTraceBookmark(authReq.user!.id, {
        algorithmId: sanitizeString(algorithmId),
        stepIndex,
        stepSnapshot: serializedSnapshot.slice(0, 20000),
        note: note ? sanitizeString(note) : "",
      });
      return res.status(201).json({ success: true, bookmark });
    } catch (err) {
      return next(err);
    }
  },

  async removeTraceBookmark(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!id) {
        return res
          .status(400)
          .json({ error: "Validation Error", message: "Bookmark ID is required." });
      }
      const deleted = await userService.removeTraceBookmark(authReq.user!.id, id);
      if (!deleted) {
        return res.status(404).json({ error: "Not Found", message: "Trace bookmark not found." });
      }
      return res.json({ success: true, message: "Trace bookmark removed." });
    } catch (err) {
      return next(err);
    }
  },

  async getCustomTestCases(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const algorithmId =
        typeof req.query.algorithmId === "string" ? req.query.algorithmId : undefined;
      const testCases = await userService.getCustomTestCases(authReq.user!.id, algorithmId);
      return res.json({ success: true, testCases });
    } catch (err) {
      return next(err);
    }
  },

  async saveCustomTestCase(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const {
        algorithmId,
        title,
        input,
        inputPayload,
        adversarialReason,
        expectedBehavior,
        source,
      } = req.body;

      const inputRaw =
        typeof input === "string" ? input : JSON.stringify(inputPayload ?? input ?? "");
      const testCase = await userService.saveCustomTestCase(authReq.user!.id, {
        algorithmId: sanitizeString(algorithmId),
        title: sanitizeString(title),
        inputRaw,
        inputPayload,
        adversarialReason: adversarialReason ? sanitizeString(adversarialReason) : "",
        expectedBehavior: expectedBehavior ? sanitizeString(expectedBehavior) : "",
        source: source === "gemini" ? "gemini" : "user",
      });
      return res.status(201).json({ success: true, testCase });
    } catch (err) {
      return next(err);
    }
  },

  async deleteCustomTestCase(req: Request, res: Response, next: NextFunction) {
    try {
      const authReq = req as AuthenticatedRequest;
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!id) {
        return res
          .status(400)
          .json({ error: "Validation Error", message: "Test case ID is required." });
      }
      const deleted = await userService.deleteCustomTestCase(authReq.user!.id, id);
      if (!deleted) {
        return res.status(404).json({ error: "Not Found", message: "Custom test case not found." });
      }
      return res.json({ success: true, message: "Custom test case removed." });
    } catch (err) {
      return next(err);
    }
  },
};

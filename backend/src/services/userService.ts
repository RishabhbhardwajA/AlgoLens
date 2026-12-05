import { userRepository } from "../repositories/userRepository.js";
import type {
  ProgressRecord,
  SnippetRecord,
  ChallengeAttemptRecord,
  ChallengeStats,
  BookmarkedTraceRecord,
  WeakTopicSummary,
  CustomTestCaseRecord,
} from "../types/index.js";

export const userService = {
  async getBookmarks(userId: string): Promise<string[]> {
    return userRepository.getBookmarks(userId);
  },

  async addBookmark(userId: string, algorithmId: string): Promise<string[]> {
    await userRepository.addBookmark(userId, algorithmId.trim());
    return userRepository.getBookmarks(userId);
  },

  async removeBookmark(userId: string, algorithmId: string): Promise<string[]> {
    await userRepository.removeBookmark(userId, algorithmId.trim());
    return userRepository.getBookmarks(userId);
  },

  async getProgress(userId: string): Promise<ProgressRecord[]> {
    return userRepository.getProgress(userId);
  },

  async recordProgress(
    userId: string,
    algorithmId: string,
    data: { completed?: boolean; quiz_score?: number; steps_explored?: number }
  ): Promise<ProgressRecord> {
    return userRepository.recordProgress(userId, algorithmId.trim(), data);
  },

  async getSnippets(userId: string): Promise<SnippetRecord[]> {
    return userRepository.getSnippets(userId);
  },

  async saveSnippet(
    userId: string,
    data: { title: string; code: string; input_data?: string; algorithm_category?: string }
  ): Promise<SnippetRecord> {
    return userRepository.createSnippet(userId, data);
  },

  async deleteSnippet(userId: string, snippetId: string): Promise<boolean> {
    return userRepository.deleteSnippet(userId, snippetId);
  },

  async recordChallengeAttempt(
    userId: string,
    data: {
      algorithmId: string;
      stepIndex: number;
      challengeType: string;
      selectedOption: string;
      correctOption: string;
      isCorrect: boolean;
      xpEarned: number;
    }
  ): Promise<ChallengeAttemptRecord> {
    return userRepository.recordChallengeAttempt(userId, data);
  },

  async getChallengeStats(userId: string): Promise<ChallengeStats> {
    return userRepository.getChallengeStats(userId);
  },

  async getWeakTopicsAnalytics(userId: string): Promise<WeakTopicSummary[]> {
    return userRepository.getWeakTopicsAnalytics(userId);
  },

  async getTraceBookmarks(userId: string): Promise<BookmarkedTraceRecord[]> {
    return userRepository.getTraceBookmarks(userId);
  },

  async addTraceBookmark(
    userId: string,
    data: { algorithmId: string; stepIndex: number; stepSnapshot: string; note?: string }
  ): Promise<BookmarkedTraceRecord> {
    return userRepository.addTraceBookmark(userId, data);
  },

  async removeTraceBookmark(userId: string, bookmarkId: string): Promise<boolean> {
    return userRepository.removeTraceBookmark(userId, bookmarkId);
  },

  async getCustomTestCases(
    userId: string,
    algorithmId?: string
  ): Promise<CustomTestCaseRecord[]> {
    return userRepository.getCustomTestCases(userId, algorithmId);
  },

  async saveCustomTestCase(
    userId: string,
    data: {
      algorithmId: string;
      title: string;
      inputRaw: string;
      inputPayload?: unknown;
      adversarialReason?: string;
      expectedBehavior?: string;
      source?: "user" | "gemini";
    }
  ): Promise<CustomTestCaseRecord> {
    return userRepository.createCustomTestCase(userId, data);
  },

  async deleteCustomTestCase(userId: string, testCaseId: string): Promise<boolean> {
    return userRepository.deleteCustomTestCase(userId, testCaseId);
  },
};

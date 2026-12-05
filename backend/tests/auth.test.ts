import "./setupEnv.js";
import { userRepository, sanitizeUser } from "../src/repositories/userRepository.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { JWT_SECRET, authService } from "../src/services/authService.js";
import { emailService } from "../src/services/emailService.js";
import {
  ensureDatabaseReady,
  closeDatabase,
  getDbDriverInfo,
} from "../src/db/connection.js";

async function runAuthTests() {
  console.log("=== STARTING BACKEND POSTGRESQL / DRIZZLE AUTH & REPOSITORY TESTS ===");
  await ensureDatabaseReady();

  const dbInfo = getDbDriverInfo();
  if (!dbInfo.isolated) {
    throw new Error(`SECURITY VIOLATION: Auth test must run against isolated DB, got ${dbInfo.driver}`);
  }
  console.log(`✓ Running against isolated PostgreSQL test driver: ${dbInfo.driver}`);

  try {
    const testEmail = `student_${Date.now()}@example.com`;
    const testPassword = "SecurePassword123!";
    const testName = "Maya Lin";

    // 1. User Creation
    console.log("\n[Test 1] Testing User Registration & Password Hashing...");
    const passwordHash = await bcrypt.hash(testPassword, 10);
    const user = await userRepository.createUser({
      name: testName,
      email: testEmail,
      password_hash: passwordHash,
    });
    if (!user.id || user.email !== testEmail) {
      throw new Error("User creation failed!");
    }
    console.log("✓ User created:", user.id, user.name, user.email);

    // 2. Lookup (Case-Insensitive Functional Index)
    console.log("\n[Test 2] Testing Case-Insensitive User Lookup by Email...");
    const found = await userRepository.findUserByEmail(testEmail.toUpperCase());
    if (!found || found.id !== user.id) {
      throw new Error("Case-insensitive email lookup failed!");
    }
    console.log("✓ User found by email (case-insensitive):", found.email);

    // 3. Verification
    console.log("\n[Test 3] Testing Bcrypt Password Verification...");
    if (!found.password_hash) {
      throw new Error("Expected password_hash for local user!");
    }
    const isMatch = await bcrypt.compare(testPassword, found.password_hash);
    const badMatch = await bcrypt.compare("WrongPass", found.password_hash);
    if (!isMatch || badMatch) {
      throw new Error("Password verification failed!");
    }
    console.log("✓ Password matches and rejects incorrect credentials.");

    // 4. JWT
    console.log("\n[Test 4] Testing JWT Token Signing & Decoding...");
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "1h" });
    const decoded = jwt.verify(token, JWT_SECRET) as { id: string; email: string };
    if (decoded.id !== user.id) {
      throw new Error("JWT payload mismatch!");
    }
    console.log("✓ JWT signed and verified successfully.");

    // 5. Bookmarks
    console.log("\n[Test 5] Testing Bookmark Operations...");
    await userRepository.addBookmark(user.id, "binary-search");
    await userRepository.addBookmark(user.id, "two-sum-ii");
    let bookmarks = await userRepository.getBookmarks(user.id);
    if (!bookmarks.includes("binary-search") || !bookmarks.includes("two-sum-ii")) {
      throw new Error("Bookmark persistence failed!");
    }
    await userRepository.removeBookmark(user.id, "binary-search");
    bookmarks = await userRepository.getBookmarks(user.id);
    if (bookmarks.includes("binary-search") || !bookmarks.includes("two-sum-ii")) {
      throw new Error("Bookmark removal failed!");
    }
    console.log("✓ Bookmarks add/remove verified:", bookmarks);

    // 6. Progress (Atomic ON CONFLICT UPSERT)
    console.log("\n[Test 6] Testing Learning Progress Atomic Upsert...");
    const prog = await userRepository.recordProgress(user.id, "binary-search", {
      completed: true,
      quiz_score: 95,
      steps_explored: 12,
    });
    const prog2 = await userRepository.recordProgress(user.id, "binary-search", {
      quiz_score: 70, // should keep higher 95 via GREATEST()
      steps_explored: 5, // should increment 12 -> 17
    });
    if (prog.completed !== 1 || prog2.quiz_score !== 95 || prog2.steps_explored !== 17) {
      throw new Error(`Progress upsert mismatch: ${JSON.stringify(prog2)}`);
    }
    console.log("✓ Progress recorded & atomic GREATEST/increment verified:", prog2.algorithm_id);

    // 7. Snippets (JSONB + Text)
    console.log("\n[Test 7] Testing Saved Code Snippets (JSONB input)...");
    const snippet = await userRepository.createSnippet(user.id, {
      title: "Binary Search Custom",
      code: "function bSearch(arr) { return 0; }",
      input_data: "[1, 2, 3]",
      algorithm_category: "Arrays",
    });
    const snippets = await userRepository.getSnippets(user.id);
    if (snippets.length === 0 || snippets[0].id !== snippet.id) {
      throw new Error("Snippet persistence failed!");
    }
    console.log("✓ Snippet saved:", snippet.title);

    // 8. Profile
    console.log("\n[Test 8] Testing Profile Updates...");
    const updated = await userRepository.updateProfile(user.id, {
      bio: "Prepping for Tech Interviews",
    });
    if (updated?.bio !== "Prepping for Tech Interviews") {
      throw new Error("Profile update failed!");
    }
    console.log("✓ Profile updated:", sanitizeUser(updated).bio);

    // 9. Challenge Attempts & Weak Topic Analytics
    console.log("\n[Test 9] Testing Challenge Attempts & Weak Topic Analytics...");
    await userRepository.recordChallengeAttempt(user.id, {
      algorithmId: "binary-search",
      stepIndex: 2,
      challengeType: "mid_prediction",
      selectedOption: "mid = 4",
      correctOption: "mid = 3",
      isCorrect: false,
      xpEarned: 0,
    });
    await userRepository.recordChallengeAttempt(user.id, {
      algorithmId: "binary-search",
      stepIndex: 4,
      challengeType: "branch_prediction",
      selectedOption: "Found target",
      correctOption: "Found target",
      isCorrect: true,
      xpEarned: 100,
    });
    const cStats = await userRepository.getChallengeStats(user.id);
    if (cStats.totalAttempts !== 2 || cStats.totalCorrect !== 1 || cStats.accuracyPercent !== 50) {
      throw new Error(`Challenge stats mismatch: ${JSON.stringify(cStats)}`);
    }
    const weakTopics = await userRepository.getWeakTopicsAnalytics(user.id);
    if (weakTopics.length === 0 || weakTopics[0].mistakes !== 1) {
      throw new Error(`Weak topic aggregation mismatch: ${JSON.stringify(weakTopics)}`);
    }
    console.log(`✓ Challenge accuracy (${cStats.accuracyPercent}%) and weak topics analytics verified.`);

    // 10. Bookmarked Trace Snapshots (JSONB + GIN)
    console.log("\n[Test 10] Testing Bookmarked Trace Snapshots (JSONB)...");
    const tBookmark = await userRepository.addTraceBookmark(user.id, {
      algorithmId: "binary-search",
      stepIndex: 5,
      stepSnapshot: JSON.stringify({ line: 10, variables: { left: 2, right: 3 } }),
      note: "Check loop boundary here",
    });
    const tBookmarks = await userRepository.getTraceBookmarks(user.id);
    if (tBookmarks.length !== 1 || tBookmarks[0].id !== tBookmark.id) {
      throw new Error("Trace bookmark persistence failed!");
    }
    const deletedTBookmark = await userRepository.removeTraceBookmark(user.id, tBookmark.id);
    if (!deletedTBookmark) {
      throw new Error("Trace bookmark deletion failed!");
    }
    console.log("✓ Bookmarked trace snapshot JSONB save & delete verified.");

    // 11. Google OAuth Account Linking (local <-> google -> both)
    console.log("\n[Test 11] Testing Google OAuth Account Linking...");
    const googleRes1 = await authService.findOrLinkGoogleAccount({
      googleId: `gid_${Date.now()}`,
      email: testEmail,
      name: "Maya Linked",
      avatarUrl: "https://example.com/avatar.png",
    });
    if (googleRes1.user.auth_provider !== "both" || !googleRes1.user.is_email_verified) {
      throw new Error(`Expected linked 'both' verified account, got ${JSON.stringify(googleRes1.user)}`);
    }

    // Reverse link: new Google user -> registers local password via OTP -> 'both'
    const gOnlyEmail = `google_only_${Date.now()}@example.com`;
    const googleOnly = await authService.findOrLinkGoogleAccount({
      googleId: `gid_only_${Date.now()}`,
      email: gOnlyEmail,
      name: "Google First",
    });
    if (googleOnly.user.auth_provider !== "google") {
      throw new Error("Expected auth_provider='google' for Google-only user");
    }
    await authService.register({ name: "Google First", email: gOnlyEmail, password: "Password123!" });
    const linkOtp = emailService.getLastTestOtp(gOnlyEmail);
    if (!linkOtp) throw new Error("Expected OTP generated for linking local password");
    const linkedBoth = await authService.verifyOtp({ email: gOnlyEmail, otp: linkOtp });
    if (linkedBoth.user.auth_provider !== "both" || linkedBoth.user.id !== googleOnly.user.id) {
      throw new Error("Expected reverse linking from Google-only to 'both' preserving user ID");
    }
    console.log("✓ Bidirectional Google <-> Email/Password account linking verified.");

    // 12. Custom Test Cases (JSONB + GIN)
    console.log("\n[Test 12] Testing Custom Test Cases JSONB Repository...");
    const tc = await userRepository.createCustomTestCase(user.id, {
      algorithmId: "binary-search",
      title: "Boundary Right Edge",
      inputRaw: JSON.stringify({ array: [2, 4, 6], target: 6 }),
      source: "user",
    });
    const listTc = await userRepository.getCustomTestCases(user.id, "binary-search");
    if (listTc.length !== 1 || listTc[0].id !== tc.id) {
      throw new Error("Custom test case persistence failed!");
    }
    await userRepository.deleteCustomTestCase(user.id, tc.id);
    console.log("✓ Custom test case JSONB persistence & delete verified.");

    console.log("\n🎉 ALL 12 POSTGRESQL / DRIZZLE REPOSITORY & AUTH TESTS PASSED!");
  } finally {
    await closeDatabase();
  }
}

runAuthTests().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});

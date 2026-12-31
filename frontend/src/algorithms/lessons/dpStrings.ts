import { fields, requireInput, text } from "./inputs";
import { lesson, table } from "./lesson";
import type { TraceCoordinate } from "@/engine/executionTypes";

type PrefixMode = "lcs" | "substring" | "edit" | "count" | "supersequence" | "wildcard" | "regex";
function prefixLesson(id: string, mode: PrefixMode, example: unknown, output: unknown) {
  return lesson({
    id, example, output, constraints: "Two strings, each up to 20 Unicode code points. Regex allows literals, dot and valid postfix stars.",
    application: mode === "edit" ? "Compare text revisions with a minimum edit count." : "Compare or match prefixes without recomputing their histories.",
    pitfall: mode === "substring" ? "A mismatch breaks a contiguous match and resets its length." : "Use the correct empty-prefix cases before extending either string.",
    pseudocode: [
      "Initialize the empty-prefix row and column.",
      "At each cell, compare the final characters and combine the highlighted smaller prefixes.",
      "Follow the prefix decisions backward when reconstructing an answer.",
    ],
    read(raw) {
      const input = fields(raw, ["a", "b"]);
      const a = Array.from(text(input.a, 20, "a")), b = Array.from(text(input.b, 20, "b"));
      if (mode === "regex") {
        requireInput(b.every((char, i) => char !== "*" || (i > 0 && b[i - 1] !== "*")),
          "A regex star must follow a literal or dot.");
      }
      return { a, b };
    },
    run({ a, b }, show) {
      const dp: (number | null)[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(null));
      const title = "Prefixes of a (rows) and b (columns)";
      const labels = { rowLabels: ["∅", ...a], columnLabels: ["∅", ...b] };
      dp[0][0] = Number(mode === "count" || mode === "regex" || mode === "wildcard");
      for (let i = 1; i <= a.length; i++) dp[i][0] = mode === "edit" ? i : mode === "count" ? 1 : 0;
      for (let j = 1; j <= b.length; j++) {
        dp[0][j] = mode === "edit" ? j
          : mode === "wildcard" && b[j - 1] === "*" ? dp[0][j - 1]
            : mode === "regex" && b[j - 1] === "*" ? dp[0][j - 2] : 0;
      }
      show(1, table(title, dp, [0, 0], [], labels), "Empty-prefix states are established before extending either input.");
      let best = 0;
      for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
          const same = a[i - 1] === b[j - 1];
          const left = dp[i][j - 1]!, up = dp[i - 1][j]!, diag = dp[i - 1][j - 1]!;
          const above: TraceCoordinate = [i - 1, j], before: TraceCoordinate = [i, j - 1], both: TraceCoordinate = [i - 1, j - 1];
          let dependencies: TraceCoordinate[];
          let result: number;
          let explanation: string;
          switch (mode) {
            case "edit":
              dependencies = same ? [both] : [above, before, both];
              result = same ? diag : 1 + Math.min(left, up, diag);
              explanation = same ? "Matching final characters add no edit." : "Compare deletion, insertion, and substitution.";
              break;
            case "substring":
              dependencies = same ? [both] : [];
              result = same ? diag + 1 : 0;
              explanation = same ? "Extend the contiguous match." : "A mismatch ends the contiguous match.";
              break;
            case "count":
              dependencies = same ? [above, both] : [above];
              result = up + (same ? diag : 0);
              explanation = "Skip the source character, or use it when it equals the next target character.";
              break;
            case "wildcard":
              dependencies = b[j - 1] === "*" ? [before, above] : [both];
              result = b[j - 1] === "*" ? Number(Boolean(left || up)) : Number((same || b[j - 1] === "?") && Boolean(diag));
              explanation = b[j - 1] === "*" ? "A star matches nothing or consumes another character." : "A literal or question mark advances both prefixes.";
              break;
            case "regex": {
              const star = b[j - 1] === "*";
              const repeat = star && (b[j - 2] === "." || b[j - 2] === a[i - 1]);
              dependencies = star ? repeat ? [[i, j - 2], above] : [[i, j - 2]] : [both];
              result = star ? Number(Boolean(dp[i][j - 2] || (repeat && up)))
                : Number((same || b[j - 1] === ".") && Boolean(diag));
              explanation = star ? "Skip the repeated atom, or consume a matching character with it." : "The final atom must match the final character.";
              break;
            }
            default:
              dependencies = same ? [both] : [above, before];
              result = same ? diag + 1 : Math.max(left, up);
              explanation = same ? "Extend a common subsequence with the matching character." : "Skip one of the two final characters.";
          }
          dp[i][j] = result;
          best = Math.max(best, result);
          show(2, table(title, dp, [i, j], dependencies, labels), explanation, { result });
        }
      }
      if (mode === "substring") return best;
      if (mode === "regex" || mode === "wildcard") return Boolean(dp[a.length][b.length]);
      if (mode !== "supersequence") return dp[a.length][b.length];
      let i = a.length, j = b.length;
      const reverse: string[] = [];
      while (i || j) {
        const current: TraceCoordinate = [i, j];
        if (i && j && a[i - 1] === b[j - 1]) { reverse.push(a[--i]); j--; }
        else if (i && (!j || dp[i - 1][j]! >= dp[i][j - 1]!)) reverse.push(a[--i]);
        else reverse.push(b[--j]);
        show(3, table(title, dp, current, [[i, j]], labels), "An equal character is emitted once. Otherwise preserve the optimal common subsequence.");
      }
      return reverse.reverse().join("");
    },
  });
}

function palindromeLesson(id: string, mode: "sequence" | "substring" | "insertions") {
  return lesson({
    id, example: mode === "substring" ? "forgeeksskeegfor" : "bbbab",
    output: mode === "substring" ? "geeksskeeg" : mode === "sequence" ? 4 : 1,
    constraints: "A string of at most 28 Unicode code points.",
    application: "Find mirrored structure in a sequence or plan the fewest insertions to obtain it.",
    pitfall: "A subsequence may skip mismatched endpoints. A substring must stay contiguous.",
    pseudocode: ["Initialize all one-character intervals.", "Grow intervals. Compare the endpoints and consult the appropriate inner intervals."],
    read: (raw) => Array.from(text(raw, 28)),
    run(chars, show) {
      const n = chars.length;
      const dp: (number | null)[][] = Array.from({ length: n }, () => Array(n).fill(null));
      const substr = mode === "substring";
      const title = substr ? "Palindromic interval flags" : "Longest palindromic subsequence by interval";
      if (!n) return substr ? "" : 0;
      for (let i = 0; i < n; i++) dp[i][i] = 1;
      show(1, table(title, dp, [0, 0]), "Each one-character interval is already a palindrome.");
      let best = 1, start = 0;
      for (let len = 2; len <= n; len++) {
        for (let left = 0; left + len <= n; left++) {
          const right = left + len - 1, same = chars[left] === chars[right];
          const inner = len === 2 ? (substr ? 1 : 0) : dp[left + 1][right - 1]!;
          const deps: TraceCoordinate[] = same ? (len > 2 ? [[left + 1, right - 1]] : [])
            : substr ? [] : [[left + 1, right], [left, right - 1]];
          dp[left][right] = substr ? Number(same && inner === 1)
            : same ? inner + 2 : Math.max(dp[left + 1][right]!, dp[left][right - 1]!);
          if (substr && dp[left][right] === 1 && len > best) { best = len; start = left; }
          show(2, table(title, dp, [left, right], deps, { rowLabels: chars, columnLabels: chars }),
            same ? "Equal endpoints allow us to extend the inner interval." : "Mismatched endpoints cannot extend the same palindrome.");
        }
      }
      return substr ? chars.slice(start, start + best).join("") : mode === "sequence" ? dp[0][n - 1] : n - dp[0][n - 1]!;
    },
  });
}

export const stringDpLessons = [
  prefixLesson("longest-common-subsequence", "lcs", { a: "abcde", b: "ace" }, 3),
  prefixLesson("longest-common-substring", "substring", { a: "xabcd", b: "zzabc" }, 3),
  prefixLesson("edit-distance", "edit", { a: "horse", b: "ros" }, 3),
  prefixLesson("distinct-subsequences", "count", { a: "rabbbit", b: "rabbit" }, 3),
  prefixLesson("shortest-common-supersequence", "supersequence", { a: "abac", b: "cab" }, "cabac"),
  prefixLesson("wildcard-matching", "wildcard", { a: "adceb", b: "*a*b" }, true),
  prefixLesson("regular-expression-matching", "regex", { a: "aab", b: "c*a*b" }, true),
  palindromeLesson("longest-palindromic-subsequence", "sequence"),
  palindromeLesson("longest-palindromic-substring", "substring"),
  palindromeLesson("minimum-insertions-palindrome", "insertions"),
  lesson({
    id: "interleaving-string", example: { a: "aab", b: "axy", target: "aaxaby" }, output: true,
    constraints: "a and b up to 20 code points each, target up to 40.", application: "Validate a recorded merge of two ordered event streams.",
    pitfall: "Check both candidate predecessors when the next character matches both sources.",
    pseudocode: ["Reject mismatched total lengths and seed the empty prefixes.", "Extend a reachable prefix from either input when its next character matches."],
    read(raw) {
      const values = fields(raw, ["a", "b", "target"]);
      return [Array.from(text(values.a, 20)), Array.from(text(values.b, 20)), Array.from(text(values.target, 40))] as const;
    },
    run([a, b, target], show) {
      if (a.length + b.length !== target.length) {
        show(1, table("Lengths", [[a.length + b.length, target.length]]), "The lengths must add up exactly.");
        return false;
      }
      const dp: (boolean | null)[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(null));
      dp[0][0] = true;
      const title = "Reachable prefix pairs", labels = { rowLabels: ["∅", ...a], columnLabels: ["∅", ...b] };
      show(1, table(title, dp, [0, 0], [], labels), "Empty prefixes interleave to the empty string.");
      for (let i = 0; i <= a.length; i++) {
        for (let j = 0; j <= b.length; j++) {
          if (!i && !j) continue;
          const deps: TraceCoordinate[] = [];
          const last = target[i + j - 1];
          if (i && last === a[i - 1]) deps.push([i - 1, j]);
          if (j && last === b[j - 1]) deps.push([i, j - 1]);
          dp[i][j] = deps.some(([r, c]) => dp[r][c]);
          show(2, table(title, dp, [i, j], deps, labels), "At least one matching predecessor must be reachable.", { last });
        }
      }
      return dp[a.length][b.length];
    },
  }),
];

import { fields, requireInput, text } from "./inputs";
import { lesson, table } from "./lesson";

type MatchMethod = "kmp" | "rabin-karp" | "z-algorithm" | "boyer-moore";

const matchingSteps: Record<MatchMethod, string[]> = {
  kmp: ["Compute the pattern's longest proper border at each position.", "Scan the text, falling back through known borders on mismatches."],
  "rabin-karp": ["Hash the pattern and the first full window.", "Roll to each new window and verify matching hashes character by character."],
  "z-algorithm": ["Compute prefix matches on pattern, delimiter, and text.", "Report text positions whose match length reaches the pattern length."],
  "boyer-moore": ["Record the last pattern index of each character.", "Compare right to left and shift by the bad-character rule after a mismatch."],
};

function matches(id: MatchMethod) {
  return lesson({
    id, example: { text: "ababaabababa", pattern: "aba" }, output: [0, 2, 5, 7, 9],
    constraints: "Text up to 48 Unicode code points and pattern length 1–16. Results are zero-based code point indices.",
    application: "Find overlapping terms in a text stream.",
    pitfall: id === "rabin-karp" ? "A matching hash still requires comparison." : "Preserve possible overlapping matches when advancing.",
    pseudocode: matchingSteps[id],
    read(raw) {
      const input = fields(raw, ["text", "pattern"]);
      const pattern = Array.from(text(input.pattern, 16, "Pattern"));
      requireInput(pattern.length > 0, "Pattern must contain at least one character.");
      return { source: Array.from(text(input.text, 48)), pattern };
    },
    run({ source, pattern }, show) {
      const found: number[] = [];
      const m = pattern.length;
      if (m > source.length) return found;
      if (id === "kmp") {
        const borders = new Array<number>(m).fill(0);
        for (let i = 1, length = 0; i < m; i++) {
          while (length > 0 && pattern[i] !== pattern[length]) length = borders[length - 1];
          if (pattern[i] === pattern[length]) length++;
          borders[i] = length;
          show(1, table("Pattern borders", [pattern, borders], [1, i]), "Record the longest border ending at this position.");
        }
        for (let i = 0, length = 0; i < source.length; i++) {
          while (length > 0 && source[i] !== pattern[length]) length = borders[length - 1];
          if (source[i] === pattern[length]) length++;
          if (length === m) { found.push(i - m + 1); length = borders[m - 1]; }
          show(2, table("Text and pattern borders", [source, pattern, borders], [0, i]), "Update the matched prefix length using the current text character.", { length, found });
        }
      } else if (id === "rabin-karp") {
        const base = 257;
        const modulus = 65521;
        const value = (character: string) => character.codePointAt(0)!;
        let place = 1;
        let target = 0;
        let window = 0;
        for (let i = 0; i < m; i++) {
          target = (target * base + value(pattern[i])) % modulus;
          window = (window * base + value(source[i])) % modulus;
          if (i + 1 < m) place = (place * base) % modulus;
        }
        show(1, table("Pattern and initial window", [pattern, source]), "Calculate the initial pattern and window hashes.", { target, window });
        for (let start = 0; start + m <= source.length; start++) {
          if (window === target && pattern.every((character, index) => character === source[start + index])) found.push(start);
          show(2, table("Rolling window", [source, pattern], [0, start]), "Verify any equal hash against the underlying characters.", { target, window, found });
          if (start + m < source.length) {
            const lower = (window - (value(source[start]) * place) % modulus + modulus) % modulus;
            window = (lower * base + value(source[start + m])) % modulus;
          }
        }
      } else if (id === "z-algorithm") {
        const combined = [...pattern, null, ...source];
        const z = new Array<number>(combined.length).fill(0);
        for (let i = 1, left = 0, right = 0; i < combined.length; i++) {
          if (i <= right) z[i] = Math.min(right - i + 1, z[i - left]);
          while (i + z[i] < combined.length && combined[z[i]] === combined[i + z[i]]) z[i]++;
          if (i + z[i] - 1 > right) { left = i; right = i + z[i] - 1; }
          show(1, table("Concatenation and Z lengths", [combined, z], [1, i]), "Extend the prefix match using the current window.", { left, right });
          if (i > m && z[i] === m) {
            found.push(i - m - 1);
            show(2, table("Full prefix match", [combined, z], [1, i]), "The full pattern begins at the corresponding text offset.", { found });
          }
        }
      } else {
        const last = new Map(pattern.map((character, index) => [character, index]));
        show(1, table("Last occurrence in the pattern", [[...last.keys()], [...last.values()]]), "Record each character's rightmost position.");
        for (let start = 0; start + m <= source.length;) {
          let index = m - 1;
          while (index >= 0 && pattern[index] === source[start + index]) index--;
          if (index < 0) found.push(start);
          const shift = index < 0 ? 1 : Math.max(1, index - (last.get(source[start + index]) ?? -1));
          show(2, table("Right-to-left search", [source, pattern], [0, start + Math.max(index, 0)]), "Shift by the mismatched character's last position, or advance one after a match.", { start, shift, found });
          start += shift;
        }
      }
      return found;
    },
  });
}

const palindrome = lesson({
  id: "manacher", example: "babad", output: "bab", constraints: "Up to 48 Unicode code points. Equal-length answers use the leftmost start.",
  application: "Find a maximal symmetric span.", pitfall: "Internal separators keep odd and even centers in the same coordinate system.",
  pseudocode: ["Initialize the radius from a mirror inside the current boundary.", "Expand the radius and update the right boundary and longest span."],
  read: (raw) => Array.from(text(raw, 48)),
  run(source, show) {
    const expanded: Array<string | null> = [null];
    source.forEach((character) => expanded.push(character, null));
    const radii = expanded.map(() => 0);
    let center = 0;
    let right = 0;
    let bestCenter = 0;
    for (let i = 0; i < expanded.length; i++) {
      if (i < right) radii[i] = Math.min(right - i, radii[2 * center - i]);
      show(1, table("Characters and palindrome radii", [expanded, radii], [1, i]), "Start with the radius already guaranteed by symmetry.");
      while (i - radii[i] > 0 && i + radii[i] + 1 < expanded.length && expanded[i - radii[i] - 1] === expanded[i + radii[i] + 1]) radii[i]++;
      if (i + radii[i] > right) { center = i; right = i + radii[i]; }
      if (radii[i] > radii[bestCenter]) bestCenter = i;
      show(2, table("Characters and palindrome radii", [expanded, radii], [1, i]), "Extend past the guaranteed span and retain the first longest center.", { center, right, bestCenter });
    }
    const start = (bestCenter - radii[bestCenter]) / 2;
    return source.slice(start, start + radii[bestCenter]).join("");
  },
});

const commonPrefix = lesson({
  id: "longest-common-prefix", example: ["flower", "flow", "flight"], output: "fl",
  constraints: "Up to 12 strings of up to 24 Unicode code points.", application: "Identify shared prefixes for autocomplete groups.", pitfall: "An empty input or any empty word yields an empty prefix.",
  pseudocode: ["Compare each word to the prefix shared so far.", "Shrink the prefix at the first mismatch or word end."],
  read(raw) {
    requireInput(Array.isArray(raw) && raw.length <= 12, "Enter up to 12 strings.");
    return raw.map((word) => Array.from(text(word, 24, "Word")));
  },
  run(words, show) {
    let prefix = words[0] ?? [];
    for (const word of words.slice(1)) {
      let length = 0;
      while (length < prefix.length && length < word.length && prefix[length] === word[length]) length++;
      show(1, table("Current prefix and word", [prefix, word]), "Compare the next word up to the first difference.", { length });
      prefix = prefix.slice(0, length);
      show(2, table("Shared prefix", [prefix]), "Restrict the shared prefix to the matching characters.");
    }
    return prefix.join("");
  },
});

export const stringLessons = [matches("kmp"), matches("rabin-karp"), matches("z-algorithm"), palindrome, matches("boyer-moore"), commonPrefix];

import { fields, integer } from "./inputs";
import { lesson, table } from "./lesson";

const gcd = lesson({
  id: "euclidean-algorithm", example: { a: 48, b: 18 }, output: 6,
  constraints: "Two integers from −1,000,000 to 1,000,000. The GCD of 0 and 0 is defined here as 0.", application: "Reduce fractions or find shared cycle lengths.", pitfall: "Normalize signs before taking remainders.",
  pseudocode: ["Normalize the signs of both inputs.", "Replace the pair with the second value and the remainder until the second value is zero."],
  read(raw) {
    const input = fields(raw, ["a", "b"]);
    return { a: integer(input.a, -1000000, 1000000, "a"), b: integer(input.b, -1000000, 1000000, "b") };
  },
  run(input, show) {
    let a = Math.abs(input.a);
    let b = Math.abs(input.b);
    show(1, table("Euclidean operands", [[a, b]]), "Work with the absolute values.");
    while (b > 0) {
      const remainder = a % b;
      show(2, table("Division with remainder", [[a, b, remainder]], [0, 2]), "The remainder replaces the second operand while preserving the GCD.");
      [a, b] = [b, remainder];
    }
    return a;
  },
});

const sieve = lesson({
  id: "sieve-of-eratosthenes", example: 20, output: [2, 3, 5, 7, 11, 13, 17, 19],
  constraints: "Upper limit from 0 to 100.", application: "Precompute primes for repeated small-number queries.", pitfall: "Begin marking at p² because smaller multiples were handled earlier.",
  pseudocode: ["Initialize candidates from 2 through the upper limit.", "Mark multiples of each surviving prime starting at its square."],
  read: (raw) => integer(raw, 0, 100, "Upper limit"),
  run(n, show) {
    const values = Array.from({ length: n + 1 }, (_, index) => index);
    const remaining = values.map((value) => value >= 2);
    const view = () => [values, remaining.map((prime) => prime ? "candidate" : "×")];
    show(1, table("Prime candidates", view()), "Only integers greater than one can be prime.");
    for (let p = 2; p * p <= n; p++) {
      if (!remaining[p]) continue;
      for (let multiple = p * p; multiple <= n; multiple += p) {
        if (!remaining[multiple]) continue;
        remaining[multiple] = false;
        show(2, table("Mark composite multiples", view(), [1, multiple], [[0, p]]), "A multiple of the selected prime is composite.", { prime: p, multiple });
      }
    }
    return values.filter((value) => remaining[value]);
  },
});

const power = lesson({
  id: "fast-exponentiation", example: { base: 3, exponent: 5 }, output: 243,
  constraints: "Integer base −10–10 and exponent 0–15. This lesson returns 1 for exponent 0.", application: "Compute integer powers from exponent bits.", pitfall: "Only multiply the accumulator for a set bit.",
  pseudocode: ["Multiply the result if the current exponent bit is set.", "Halve the exponent and square the base for the next bit."],
  read(raw) {
    const input = fields(raw, ["base", "exponent"]);
    return { base: integer(input.base, -10, 10, "Base"), exponent: integer(input.exponent, 0, 15, "Exponent") };
  },
  run({ base, exponent }, show) {
    let result = 1;
    while (exponent > 0) {
      if (exponent % 2 === 1) result *= base;
      show(1, table("Base, exponent, result", [[base, exponent, result]], [0, 2]), "The least significant exponent bit controls this multiplication.");
      exponent = Math.floor(exponent / 2);
      if (exponent > 0) base *= base;
      show(2, table("Base, exponent, result", [[base, exponent, result]], [0, 1]), "Advance to the next exponent bit.");
    }
    return result;
  },
});

export const numberTheoryLessons = [gcd, sieve, power];

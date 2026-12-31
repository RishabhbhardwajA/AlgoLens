export function requireInput(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function integer(value: unknown, min: number, max: number, label: string): number {
  requireInput(typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max,
    `${label} must be an integer from ${min} to ${max}.`);
  return value;
}

export function numbers(value: unknown, length: number, min = -100, max = 100, required = 0): number[] {
  requireInput(Array.isArray(value) && value.length >= required && value.length <= length,
    `Enter an array with ${required}–${length} numbers.`);
  return value.map((item) => integer(item, min, max, "Array value"));
}

export function text(value: unknown, max: number, label = "Text"): string {
  requireInput(typeof value === "string" && Array.from(value).length <= max,
    `${label} must be a string with at most ${max} characters.`);
  return value;
}

export function fields(value: unknown, names: readonly string[]): Record<string, unknown> {
  requireInput(value !== null && typeof value === "object" && !Array.isArray(value),
    `Enter an object with: ${names.join(", ")}.`);
  const keys = Object.keys(value);
  requireInput(keys.length === names.length && keys.every((key) => names.includes(key)),
    `Expected exactly these fields: ${names.join(", ")}.`);
  return value as Record<string, unknown>;
}

export function matrix(value: unknown, size: number, min: number, max: number): number[][] {
  requireInput(Array.isArray(value) && value.length >= 1 && value.length <= size,
    `Enter a grid with 1–${size} rows.`);
  const rows = value.map((row) => numbers(row, size, min, max, 1));
  requireInput(rows.every((row) => row.length === rows[0].length), "Every grid row must have the same width.");
  return rows;
}

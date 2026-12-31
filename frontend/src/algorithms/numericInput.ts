export function isFiniteTraceArray(input: unknown): input is number[] {
  return Array.isArray(input) && input.length <= 100 && input.every(Number.isFinite);
}

export function isAscending(input: number[]): boolean {
  return input.every((value, index) => index === 0 || input[index - 1] <= value);
}

export function rankLaunchpads<T extends { tokens: number; fairness: number }>(
  rows: readonly T[],
  minTokens: number,
): T[] {
  return [...rows].sort((a, b) =>
    Number(a.tokens < minTokens) - Number(b.tokens < minTokens) || b.fairness - a.fairness,
  )
}

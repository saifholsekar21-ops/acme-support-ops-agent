export function triageRetryDelaySeconds(attempts: number): number {
  const normalizedAttempts = Number.isFinite(attempts) ? Math.max(1, Math.floor(attempts)) : 1;
  return Math.min(3600, 30 * 2 ** (normalizedAttempts - 1));
}

export function triageAttemptsExhausted(attempts: number, maxAttempts: number): boolean {
  return Number.isFinite(attempts) && Number.isFinite(maxAttempts) && attempts >= maxAttempts;
}

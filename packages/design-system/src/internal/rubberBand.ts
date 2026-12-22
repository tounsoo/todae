/**
 * Asymptotic rubber-band resistance: `over * limit / (over + limit)`.
 * Returns 0 for non-positive overshoot or limit, and approaches `limit`
 * asymptotically without ever reaching it.
 */
export function rubberBand(over: number, limit: number): number {
  if (over <= 0 || limit <= 0) return 0;
  return (over * limit) / (over + limit);
}

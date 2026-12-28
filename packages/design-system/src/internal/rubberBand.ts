export function rubberBand(over: number, limit: number): number {
  if (over <= 0 || limit <= 0) return 0;
  return (over * limit) / (over + limit);
}

/**
 * poe.ninja's 7-day sparkline is seven daily readings of "% change since 7 days ago". The starting
 * point itself (0%) is not in the list, so a line drawn from the readings alone starts a day late
 * and can slope against the 7-day number printed beside it. This puts the start back.
 */
export function trendLine(spark: readonly number[]): number[] {
  return spark.length === 0 ? [] : [0, ...spark];
}

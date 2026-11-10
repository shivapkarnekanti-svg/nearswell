/** Round to about 5 km so requests, caches and shared links work at town level, not street level. */
export function snap(n: number): number {
  return Math.round(n * 20) / 20;
}

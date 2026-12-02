/** A search on a timeline, shared by replays and ghosts; on its own so the ghost's small parts don't load the replay engine. */

/** The index of the last time at or before `t` in ascending `times` (0 when `t` is before them all). */
export function indexAt(times: number[], t: number): number {
  let lo = 0
  let hi = times.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}

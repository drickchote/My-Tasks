import type { AwayKind } from '../core/away'
import { MINUTE } from '../core/time'

/** Being unavailable for less than this isn't worth asking about. */
export const AWAY_GRACE_MS = 2 * MINUTE

interface WatchTarget {
  idleMinutes(): number
  reportAway(kind: AwayKind, since: number): void
  heartbeat(): void
}

/**
 * Returns a check to run every few seconds. A long gap between two checks means that the computer
 * slept, which works even on systems that don't announce it.
 */
export function awayWatcher(
  target: WatchTarget,
  idleSeconds: () => number,
  now: () => number = Date.now
): () => void {
  let lastCheck = now()
  return () => {
    const current = now()
    const idleMs = idleSeconds() * 1000
    const idleLimit = target.idleMinutes() * MINUTE
    if (current - lastCheck > AWAY_GRACE_MS) target.reportAway('sleep', lastCheck)
    else if (idleLimit > 0 && idleMs >= idleLimit) target.reportAway('idle', current - idleMs)
    lastCheck = current
    target.heartbeat()
  }
}

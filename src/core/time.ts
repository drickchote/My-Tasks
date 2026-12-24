import type { TimeEntry, Weekday } from './types'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE

type Span = Pick<TimeEntry, 'startedAt' | 'endedAt'>

/** Local midnight. Days are found through the calendar because some last 23 or 25 hours. */
export function startOfDay(at: number): number {
  return new Date(at).setHours(0, 0, 0, 0)
}

export function addDays(dayStart: number, days: number): number {
  const date = new Date(dayStart)
  date.setDate(date.getDate() + days)
  return date.getTime()
}

export function weekdayOf(at: number): Weekday {
  return (new Date(at).getDay() || 7) as Weekday
}

/** Local midnight of the week's Monday. */
export function startOfWeek(at: number): number {
  return addDays(startOfDay(at), 1 - weekdayOf(at))
}

/** Time an entry spent inside [from, to). A running entry counts up to `now`. */
export function overlapMs(entry: Span, from: number, to: number, now: number): number {
  return Math.max(0, Math.min(entry.endedAt ?? now, to) - Math.max(entry.startedAt, from))
}

/** Sum of the entries inside [from, to). Entries that ran side by side each count in full. */
export function sumMs(entries: Span[], from: number, to: number, now: number): number {
  return entries.reduce((total, e) => total + overlapMs(e, from, to, now), 0)
}

/** Time on the clock inside [from, to): moments covered by several entries count once. */
export function clockMs(entries: Span[], from: number, to: number, now: number): number {
  const spans = entries
    .map((e) => [Math.max(e.startedAt, from), Math.min(e.endedAt ?? now, to)] as const)
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0])
  let total = 0
  let coveredUntil = -Infinity
  for (const [start, end] of spans) {
    if (end <= coveredUntil) continue
    total += end - Math.max(start, coveredUntil)
    coveredUntil = end
  }
  return total
}

/** "4h30", "5h", "45min". Partial minutes are dropped. */
export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / MINUTE)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0 && m > 0) return `${m}min`
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`
}

/** "1:04:09", for running timers. */
export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`
}

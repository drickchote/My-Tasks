import type { Transition } from './timer'
import { RuleError, type Task, type TimeEntry } from './types'

export type AwayKind =
  /** Nobody touched the computer for a while. */
  | 'idle'
  | 'sleep'
  /** The app wasn't running, because it crashed, was closed or the computer shut down. */
  | 'crash'

/** A period in which timers were running and the user may not have been working. */
export interface Away {
  kind: AwayKind
  since: number
}

export type AwayChoice =
  /** The time was worked. Nothing changes. */
  | { action: 'keep' }
  /** The sessions end when the user left and, optionally, start again now. */
  | { action: 'discard'; resume: boolean }
  /** The sessions end at a moment the user remembers. */
  | { action: 'end-at'; at: number }

/** Being away is normal during a break, so breaks only matter when the app wasn't running. */
export function sessionsWhileAway(tasks: Task[], open: TimeEntry[], away: Away): TimeEntry[] {
  const isBreak = (e: TimeEntry): boolean => tasks.find((t) => t.id === e.taskId)?.type === 'break'
  return open.filter((e) => e.startedAt <= away.since && (away.kind === 'crash' || !isBreak(e)))
}

export function resolveAway(
  sessions: TimeEntry[],
  away: Away,
  choice: AwayChoice,
  now: number
): Transition {
  switch (choice.action) {
    case 'keep':
      return { end: [], start: [] }
    case 'discard':
      return {
        end: sessions.map((e) => ({ entryId: e.id, endedAt: away.since, reason: away.kind })),
        start: choice.resume ? sessions.map((e) => ({ taskId: e.taskId, startedAt: now })) : []
      }
    case 'end-at':
      if (!Number.isInteger(choice.at)) throw new RuleError('Fill in when you stopped.')
      if (choice.at > now) throw new RuleError("A session can't end in the future.")
      if (sessions.some((e) => choice.at <= e.startedAt)) {
        throw new RuleError('The end has to be after the start of every session.')
      }
      return {
        end: sessions.map((e) => ({ entryId: e.id, endedAt: choice.at, reason: 'manual' })),
        start: []
      }
  }
}

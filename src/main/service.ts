import type { DatabaseSync } from 'node:sqlite'
import {
  resolveAway,
  sessionsWhileAway,
  type Away,
  type AwayChoice,
  type AwayKind
} from '../core/away'
import { sessionsCsv } from '../core/csv'
import { addDays, formatDuration, startOfWeek } from '../core/time'
import { totalMs } from '../core/totals'
import {
  completeTask,
  familyId,
  findTask,
  lastActiveTasks,
  pauseAll,
  pauseTask,
  resumableTasks,
  sortTasks,
  startTask,
  undoCompletion
} from '../core/timer'
import { RuleError, type Task, type TimeEntry } from '../core/types'
import type {
  Api,
  AwayNotice,
  CompleteResult,
  EntryInput,
  JobInput,
  Settings,
  Snapshot,
  TaskInput
} from '../shared/api'
import { transaction } from './database'
import { Store } from './store'
import { AWAY_GRACE_MS } from './watch'
import { validJob, validTask } from './validate'

/** How long after a break the app still offers to resume the work before it. */
const RESUME_WINDOW_MS = 24 * 60 * 60_000

const DEFAULT_IDLE_MINUTES = 10
const DEFAULT_SHORTCUT = 'CommandOrControl+Alt+P'
const RECENT_TASKS = 6

/** How far back the shortcut looks for the last task. */
const RESUME_LAST_WINDOW_MS = 7 * 24 * 60 * 60_000

export interface TrayTask {
  id: number
  name: string
}

export interface TrayState {
  /** Name and time of each running task. */
  running: string[]
  /** What resuming would start. */
  next: string[]
  recent: TrayTask[]
  breaks: TrayTask[]
  /** There are unattended timers to ask about first. */
  needsAnswer: boolean
}

/** Applies the rules to the database. Knows nothing about Electron, so tests can run it directly. */
export class Service implements Omit<Api, 'exportCsv'> {
  private readonly store: Store
  private away: Away | null = null

  constructor(
    private readonly db: DatabaseSync,
    private readonly onChange: () => void = () => {},
    private readonly now: () => number = Date.now
  ) {
    this.store = new Store(db)
  }

  getSnapshot(): Snapshot {
    const now = this.now()
    const monday = startOfWeek(now)
    return {
      jobs: this.store.jobs(),
      tasks: this.store.tasks(),
      links: this.store.links(),
      entries: this.store.entriesBetween(monday, addDays(monday, 7)),
      closedMs: this.store.closedMs(),
      resumable: this.resumable(now),
      away: this.awayNotice(),
      settings: this.settings()
    }
  }

  startTask(taskId: number): void {
    this.change(() => this.start(taskId, this.now()))
  }

  pauseTask(taskId: number): void {
    this.change(() =>
      this.store.applyTransition(
        pauseTask(this.store.tasks(), this.store.openEntries(), taskId, this.now())
      )
    )
  }

  completeTask(taskId: number, confirmed = false): CompleteResult {
    return this.change(() => {
      const now = this.now()
      const result = completeTask(
        this.store.tasks(),
        this.store.openEntries(),
        taskId,
        now,
        confirmed
      )
      if (result.status === 'needs-confirmation') {
        return { status: result.status, openSubtasks: result.openSubtasks.map((t) => t.name) }
      }
      this.store.applyTransition(result.transition)
      this.store.setCompleted(result.completedIds, now)
      return { status: 'done' }
    })
  }

  undoCompletion(taskId: number): void {
    this.change(() => this.store.setCompleted(undoCompletion(this.store.tasks(), taskId), null))
  }

  resumeAfterBreak(): void {
    this.change(() => {
      const now = this.now()
      for (const taskId of this.resumable(now)) this.start(taskId, now)
    })
  }

  dismissResume(): void {
    this.change(() => this.store.setSetting('resume_dismissed_at', String(this.now())))
  }

  resolveAway(choice: AwayChoice): void {
    this.change(() => {
      const { away } = this
      if (away === null) return
      const sessions = sessionsWhileAway(this.store.tasks(), this.store.openEntries(), away)
      this.store.applyTransition(resolveAway(sessions, away, choice, this.now()))
      this.away = null
    })
  }

  saveSettings({ idleMinutes, shortcut }: Settings): void {
    this.change(() => {
      if (!Number.isInteger(idleMinutes) || idleMinutes < 0 || idleMinutes > 24 * 60) {
        throw new RuleError('Choose a number of minutes, or 0 to turn the notice off.')
      }
      this.store.setSetting('idle_minutes', String(idleMinutes))
      this.store.setSetting('shortcut', shortcut)
    })
  }

  saveJob(input: JobInput): number {
    return this.change(() => {
      const job = validJob(input)
      if (job.id !== null) this.findJob(job.id)
      return this.store.saveJob(job)
    })
  }

  deleteJob(jobId: number): void {
    this.change(() => this.store.deleteJob(jobId))
  }

  saveTask(input: TaskInput): number {
    return this.change(() => {
      const { id: givenId, links, ...fields } = validTask(input)
      const tasks = this.store.tasks()
      let id: number
      if (givenId === null) {
        if (fields.parentId !== null) {
          const parent = findTask(tasks, fields.parentId)
          if (parent.parentId !== null || parent.type === 'break') {
            throw new RuleError("Subtasks can't have subtasks of their own.")
          }
          if (parent.completedAt !== null) {
            throw new RuleError('The task is complete. Undo that before adding subtasks.')
          }
          fields.jobId = parent.jobId
        }
        if (fields.type === 'work') this.findJob(fields.jobId)
        id = this.store.insertTask(fields)
      } else {
        const existing = findTask(tasks, givenId)
        // The type and the place in the hierarchy are set for good when the task is created.
        const jobId =
          existing.type === 'break' || existing.parentId !== null ? existing.jobId : fields.jobId
        if (existing.type === 'work') this.findJob(jobId)
        this.store.updateTask({
          ...existing,
          ...fields,
          type: existing.type,
          parentId: existing.parentId,
          jobId
        })
        id = givenId
      }
      this.store.replaceLinks(id, links)
      return id
    })
  }

  /** Kept apart from the other fields so that saving one never overwrites the other. */
  saveNotes(taskId: number, notes: string): void {
    this.change(() => {
      findTask(this.store.tasks(), taskId)
      this.store.setNotes(taskId, notes.trim())
    })
  }

  deleteTask(taskId: number): void {
    this.change(() => this.store.deleteTask(taskId))
  }

  moveTask(taskId: number, direction: 'up' | 'down'): void {
    this.change(() => {
      const tasks = this.store.tasks()
      const task = findTask(tasks, taskId)
      const siblings = sortTasks(
        tasks.filter(
          (t) =>
            t.type === task.type &&
            t.jobId === task.jobId &&
            t.parentId === task.parentId &&
            t.completedAt === null
        )
      )
      const index = siblings.findIndex((t) => t.id === taskId)
      const other = siblings[index + (direction === 'up' ? -1 : 1)]
      if (index !== -1 && other) this.store.swapPositions(task, other)
    })
  }

  listEntries(taskId: number): TimeEntry[] {
    return this.store.familyEntries(taskId)
  }

  entriesBetween(from: number, to: number): TimeEntry[] {
    return this.store.entriesBetween(from, to)
  }

  saveEntry(input: EntryInput): number {
    return this.change(() => {
      const now = this.now()
      const { startedAt, endedAt } = input
      const existing = input.id === null ? null : this.store.entry(input.id)
      if (existing === undefined) throw new RuleError('This session no longer exists.')
      if (!Number.isInteger(startedAt) || (endedAt !== null && !Number.isInteger(endedAt))) {
        throw new RuleError('Fill in the start and the end.')
      }
      if (endedAt === null && existing?.endedAt !== null) {
        throw new RuleError('Fill in the end of the session.')
      }
      if (startedAt > now || (endedAt !== null && endedAt > now)) {
        throw new RuleError("A session can't be in the future.")
      }
      if (endedAt !== null && endedAt <= startedAt) {
        throw new RuleError('The end has to be after the start.')
      }

      const taskId = existing?.taskId ?? input.taskId
      const family = familyId(findTask(this.store.tasks(), taskId))
      const overlaps = this.store
        .familyEntries(family)
        .some(
          (e) =>
            e.id !== input.id && e.startedAt < (endedAt ?? now) && (e.endedAt ?? now) > startedAt
        )
      if (overlaps) {
        throw new RuleError('This overlaps another session of the same task or its subtasks.')
      }

      if (!existing) {
        return this.store.insertEntry({
          taskId,
          startedAt,
          endedAt,
          edited: true,
          endReason: 'manual'
        })
      }
      if (existing.startedAt === startedAt && existing.endedAt === endedAt) return existing.id
      this.store.updateEntry({
        ...existing,
        startedAt,
        endedAt,
        edited: true,
        endReason: existing.endedAt === endedAt ? existing.endReason : 'manual'
      })
      return existing.id
    })
  }

  deleteEntry(entryId: number): void {
    this.change(() => this.store.deleteEntry(entryId))
  }

  settings(): Settings {
    return {
      idleMinutes: this.idleMinutes(),
      shortcut: this.store.setting('shortcut') ?? DEFAULT_SHORTCUT
    }
  }

  csv(from: number | null, to: number | null): string {
    const entries = this.store.entriesBetween(from ?? 0, to ?? Number.MAX_SAFE_INTEGER)
    return sessionsCsv(this.store.jobs(), this.store.tasks(), entries)
  }

  /**
   * Pauses whatever is running or, when nothing is, resumes what was running last. During a break,
   * goes back to the work it interrupted.
   */
  toggleTimers(): { action: 'paused' | 'started' | 'nothing'; tasks: string[] } {
    return this.change(() => {
      const now = this.now()
      const tasks = this.store.tasks()
      const names = (ids: number[]): string[] => ids.map((id) => findTask(tasks, id).name)
      const open = this.store.openEntries()
      const next = this.nextTasks(now)
      if (open.length > 0 && (this.currentBreak() === null || next.length === 0)) {
        this.store.applyTransition(pauseAll(open, now))
        return { action: 'paused', tasks: names(open.map((e) => e.taskId)) }
      }
      for (const taskId of next) this.start(taskId, now)
      return { action: next.length > 0 ? 'started' : 'nothing', tasks: names(next) }
    })
  }

  /** What the tray menu shows. Durations have no seconds, so it changes once a minute. */
  trayState(): TrayState {
    const now = this.now()
    const tasks = this.store.tasks()
    const open = this.store.openEntries()
    const closedMs = this.store.closedMs()
    const named = (ids: number[]): TrayTask[] =>
      ids.map((id) => ({ id, name: findTask(tasks, id).name }))
    const canStart = (task: Task): boolean =>
      task.type === 'work' &&
      task.completedAt === null &&
      (task.parentId === null || findTask(tasks, task.parentId).completedAt === null) &&
      !open.some((e) => e.taskId === task.id)
    const recent = this.store
      .recentTaskIds()
      .filter((id) => canStart(findTask(tasks, id)))
      .slice(0, RECENT_TASKS)
    return {
      running: open.map((e) => {
        const task = findTask(tasks, e.taskId)
        const ms =
          task.type === 'break' ? now - e.startedAt : totalMs(task, tasks, closedMs, open, now)
        return `${task.name} · ${formatDuration(ms)}`
      }),
      next: named(this.nextTasks(now)).map((t) => t.name),
      recent: named(recent),
      breaks: named(tasks.filter((t) => t.type === 'break').map((t) => t.id)),
      needsAnswer: this.awayNotice() !== null
    }
  }

  idleMinutes(): number {
    return Number(this.store.setting('idle_minutes') ?? DEFAULT_IDLE_MINUTES)
  }

  /** The unattended timers waiting for an answer, if any are still running. */
  awayNotice(): AwayNotice | null {
    if (this.away === null) return null
    const open = this.store.openEntries()
    const sessions = sessionsWhileAway(this.store.tasks(), open, this.away)
    if (sessions.length === 0) {
      this.away = null
      return null
    }
    return {
      ...this.away,
      sessions: sessions.map(({ taskId, startedAt }) => ({ taskId, startedAt }))
    }
  }

  /** While a notice waits for an answer, later ones are part of the same absence. */
  reportAway(kind: AwayKind, since: number): void {
    if (this.awayNotice() !== null) return
    this.away = { kind, since }
    if (this.awayNotice() !== null) this.onChange()
  }

  /**
   * Records that the app is running, so that the next start knows when it stopped. A notice without
   * an answer holds it back, and is therefore asked again after a restart.
   */
  heartbeat(): void {
    this.store.setSetting('last_seen_at', String(this.away?.since ?? this.now()))
  }

  /** Asks about sessions left open by the previous run. Call it before the first heartbeat. */
  recover(): void {
    const lastSeen = Number(this.store.setting('last_seen_at') ?? 0)
    if (lastSeen > 0 && this.now() - lastSeen > AWAY_GRACE_MS) this.reportAway('crash', lastSeen)
  }

  currentBreak(): { task: Task; entry: TimeEntry } | null {
    const tasks = this.store.tasks()
    for (const entry of this.store.openEntries()) {
      const task = findTask(tasks, entry.taskId)
      if (task.type === 'break') return { task, entry }
    }
    return null
  }

  private start(taskId: number, now: number): void {
    this.store.applyTransition(startTask(this.store.tasks(), this.store.openEntries(), taskId, now))
  }

  private nextTasks(now: number): number[] {
    const interrupted = this.resumable(now)
    if (interrupted.length > 0) return interrupted
    return lastActiveTasks(
      this.store.tasks(),
      this.store.entriesBetween(now - RESUME_LAST_WINDOW_MS, now + 1)
    )
  }

  private resumable(now: number): number[] {
    const entries = this.store.entriesBetween(now - RESUME_WINDOW_MS, now + 1)
    const dismissedAt = Number(this.store.setting('resume_dismissed_at') ?? 0)
    // A dismissal applies to what had happened by then. A later break makes a new offer.
    if (!entries.some((e) => e.startedAt > dismissedAt)) return []
    return resumableTasks(this.store.tasks(), entries)
  }

  private findJob(jobId: number | null): void {
    if (!this.store.jobs().some((j) => j.id === jobId)) throw new RuleError('Choose a job.')
  }

  /** Runs a change in full or not at all, then reports it. */
  private change<T>(run: () => T): T {
    const result = transaction(this.db, () => {
      const value = run()
      this.heartbeat()
      return value
    })
    this.onChange()
    return result
  }
}

import type { DatabaseSync } from 'node:sqlite'
import { addDays, startOfWeek } from '../core/time'
import {
  completeTask,
  familyId,
  findTask,
  pauseTask,
  resumableTasks,
  sortTasks,
  startTask,
  undoCompletion
} from '../core/timer'
import { RuleError, type Task, type TimeEntry } from '../core/types'
import type { Api, CompleteResult, EntryInput, JobInput, Snapshot, TaskInput } from '../shared/api'
import { transaction } from './database'
import { Store } from './store'
import { validJob, validTask } from './validate'

/** How long after a break the app still offers to resume the work before it. */
const RESUME_WINDOW_MS = 24 * 60 * 60_000

/** Applies the rules to the database. Knows nothing about Electron, so tests can run it directly. */
export class Service implements Api {
  private readonly store: Store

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
      resumable: this.resumable(now)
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
    const result = transaction(this.db, run)
    this.onChange()
    return result
  }
}

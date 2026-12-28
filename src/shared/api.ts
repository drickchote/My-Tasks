import type { Away, AwayChoice } from '../core/away'
import type { Job, Task, TaskLink, TaskType, TimeEntry } from '../core/types'

/** Everything the main screen needs. Sent again after every change. */
export interface Snapshot {
  jobs: Job[]
  tasks: Task[]
  links: TaskLink[]
  /** Entries that touch the current week, plus any that are still running. */
  entries: TimeEntry[]
  /** Finished time of each task since it was created, by task id. Subtasks are not included. */
  closedMs: Record<number, number>
  /** Tasks interrupted by the latest break that can still be resumed. */
  resumable: number[]
  /** Set while the user has to say what to do with timers that ran unattended. */
  away: AwayNotice | null
  settings: Settings
}

export interface AwayNotice extends Away {
  sessions: { taskId: number; startedAt: number }[]
}

export interface Settings {
  /** Minutes without activity before the app asks about running timers. Zero turns it off. */
  idleMinutes: number
  /** Pauses and resumes from any app, in Electron's accelerator format. Empty for none. */
  shortcut: string
}

/** A null id creates a new record. */
export type JobInput = Omit<Job, 'id'> & { id: number | null }

export interface LinkInput {
  url: string
  title: string
}

export interface TaskInput {
  id: number | null
  type: TaskType
  jobId: number | null
  parentId: number | null
  name: string
  expectedMinutes: number | null
  dailyGoalMin: number | null
  weeklyGoalMin: number | null
  simultaneous: boolean
  links: LinkInput[]
}

export interface EntryInput {
  id: number | null
  taskId: number
  startedAt: number
  /** Null keeps a running session running. */
  endedAt: number | null
}

export type CompleteResult =
  { status: 'done' } | { status: 'needs-confirmation'; openSubtasks: string[] }

export interface Api {
  getSnapshot(): Snapshot
  startTask(taskId: number): void
  pauseTask(taskId: number): void
  completeTask(taskId: number, confirmed?: boolean): CompleteResult
  undoCompletion(taskId: number): void
  resumeAfterBreak(): void
  dismissResume(): void
  resolveAway(choice: AwayChoice): void
  saveSettings(settings: Settings): void
  saveJob(input: JobInput): number
  deleteJob(jobId: number): void
  saveTask(input: TaskInput): number
  saveNotes(taskId: number, notes: string): void
  deleteTask(taskId: number): void
  moveTask(taskId: number, direction: 'up' | 'down'): void
  /** Sessions of a task and its subtasks, latest first. */
  listEntries(taskId: number): TimeEntry[]
  /** Sessions that touch the interval [from, to). */
  entriesBetween(from: number, to: number): TimeEntry[]
  saveEntry(input: EntryInput): number
  deleteEntry(entryId: number): void
  /** Exports the sessions that touch an interval, or all of them. False when canceled. */
  exportCsv(from: number | null, to: number | null): Promise<boolean>
}

/** Errors travel as data, since Electron rewrites the message of errors thrown over IPC. */
export type ApiResponse = { ok: true; value: unknown } | { ok: false; error: string }

export type AsyncApi = {
  [K in keyof Api]: (...args: Parameters<Api[K]>) => Promise<Awaited<ReturnType<Api[K]>>>
}

const METHODS: Record<keyof Api, true> = {
  getSnapshot: true,
  startTask: true,
  pauseTask: true,
  completeTask: true,
  undoCompletion: true,
  resumeAfterBreak: true,
  dismissResume: true,
  resolveAway: true,
  saveSettings: true,
  saveJob: true,
  deleteJob: true,
  saveTask: true,
  saveNotes: true,
  deleteTask: true,
  moveTask: true,
  listEntries: true,
  entriesBetween: true,
  saveEntry: true,
  deleteEntry: true,
  exportCsv: true
}

/** The only methods the interface may call. */
export function isApiMethod(method: string): method is keyof Api {
  return Object.hasOwn(METHODS, method)
}

/** What the preload script exposes to the interface as `window.bridge`. */
export interface Bridge {
  call(method: string, args: unknown[]): Promise<ApiResponse>
  onChange(listener: () => void): () => void
}

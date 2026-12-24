import { addDays, startOfDay, sumMs } from './time'
import type { Task, TimeEntry } from './types'

/** Entries of a task and its subtasks. */
export function entriesOf(task: Task, tasks: Task[], entries: TimeEntry[]): TimeEntry[] {
  const ids = new Set([task.id])
  for (const t of tasks) if (t.parentId === task.id) ids.add(t.id)
  return entries.filter((e) => ids.has(e.taskId))
}

/** All the time ever spent on a task and its subtasks, running sessions included. */
export function totalMs(
  task: Task,
  tasks: Task[],
  closedMs: Record<number, number>,
  entries: TimeEntry[],
  now: number
): number {
  const closed = tasks
    .filter((t) => t.id === task.id || t.parentId === task.id)
    .reduce((total, t) => total + (closedMs[t.id] ?? 0), 0)
  const open = entriesOf(task, tasks, entries).filter((e) => e.endedAt === null)
  return open.reduce((total, e) => total + Math.max(0, now - e.startedAt), closed)
}

export function todayMs(entries: TimeEntry[], now: number): number {
  const today = startOfDay(now)
  return sumMs(entries, today, addDays(today, 1), now)
}

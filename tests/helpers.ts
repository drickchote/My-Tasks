import type { Job, Task, TimeEntry } from '../src/core/types'

export const MIN = 60_000
export const HOUR = 60 * MIN

/** Local time. December 21, 2026 is a Monday. */
export const at = (day: number, hour = 0, minute = 0): number =>
  new Date(2026, 11, day, hour, minute).getTime()

export const job = (fields: Partial<Job> = {}): Job => ({
  id: 1,
  name: 'Job',
  color: '#336699',
  dailyGoalMin: null,
  weeklyGoalMin: null,
  weekdays: [1, 2, 3, 4, 5],
  ...fields
})

export const task = (id: number, fields: Partial<Task> = {}): Task => ({
  id,
  jobId: fields.type === 'break' ? null : 1,
  parentId: null,
  type: 'work',
  name: `Task ${id}`,
  expectedMinutes: null,
  dailyGoalMin: null,
  weeklyGoalMin: null,
  simultaneous: false,
  completedAt: null,
  notes: '',
  position: id,
  ...fields
})

export const entry = (
  id: number,
  taskId: number,
  startedAt: number,
  endedAt: number | null = null,
  fields: Partial<TimeEntry> = {}
): TimeEntry => ({
  id,
  taskId,
  startedAt,
  endedAt,
  edited: false,
  endReason: endedAt === null ? null : 'paused',
  ...fields
})

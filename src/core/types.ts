/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface Goals {
  dailyGoalMin: number | null
  weeklyGoalMin: number | null
}

export interface Job extends Goals {
  id: number
  name: string
  color: string
  weekdays: Weekday[]
}

export type TaskType = 'work' | 'break'

export interface Task extends Goals {
  id: number
  /** Null only for breaks. */
  jobId: number | null
  /** Set on subtasks. Nesting is limited to one level. */
  parentId: number | null
  type: TaskType
  name: string
  /** Total time to finish the task, unlike goals, which repeat. */
  expectedMinutes: number | null
  /** Ignored on subtasks, which inherit it from their parent. */
  simultaneous: boolean
  completedAt: number | null
  /** Free text. Empty when there are none. */
  notes: string
  position: number
}

export interface TaskLink {
  id: number
  taskId: number
  url: string
  title: string
}

export type EndReason =
  /** Stopped by the user. */
  | 'paused'
  /** Another task that can't run alongside this one was started. */
  | 'switched'
  /** A timed break started. These sessions can be resumed afterwards. */
  | 'break'
  | 'completed'
  /** The end was typed in by the user. */
  | 'manual'
  | 'idle'
  | 'sleep'
  | 'crash'

export interface TimeEntry {
  id: number
  taskId: number
  startedAt: number
  /** Null while the timer is running. */
  endedAt: number | null
  edited: boolean
  endReason: EndReason | null
}

/** A rule the user broke. The message is shown to them as is. */
export class RuleError extends Error {
  override name = 'RuleError'
}

import { RuleError, type EndReason, type Task, type TimeEntry } from './types'

export interface SessionEnd {
  entryId: number
  endedAt: number
  reason: EndReason
}

/** What has to change in the database to apply a timer action. */
export interface Transition {
  end: SessionEnd[]
  start: { taskId: number; startedAt: number }[]
}

const NOTHING: Transition = { end: [], start: [] }

export function findTask(tasks: Task[], id: number): Task {
  const task = tasks.find((t) => t.id === id)
  if (!task) throw new RuleError('This task no longer exists.')
  return task
}

/** The id shared by a task and all of its subtasks. */
export function familyId(task: Task): number {
  return task.parentId ?? task.id
}

export function subtasksOf(tasks: Task[], taskId: number): Task[] {
  return tasks.filter((t) => t.parentId === taskId)
}

export function isSimultaneous(tasks: Task[], task: Task): boolean {
  if (task.type === 'break') return false
  return task.parentId === null ? task.simultaneous : findTask(tasks, task.parentId).simultaneous
}

function endAll(entries: TimeEntry[], endedAt: number, reason: EndReason): SessionEnd[] {
  return entries.map((e) => ({ entryId: e.id, endedAt, reason }))
}

/**
 * Starts a task. Other sessions continue only when both tasks are simultaneous, and a session of
 * the same family always ends so that its time isn't counted twice.
 */
export function startTask(
  tasks: Task[],
  open: TimeEntry[],
  taskId: number,
  now: number
): Transition {
  const task = findTask(tasks, taskId)
  if (open.some((e) => e.taskId === taskId)) return NOTHING
  if (task.completedAt !== null) {
    throw new RuleError('This task is complete. Undo that before starting it.')
  }
  if (task.parentId !== null && findTask(tasks, task.parentId).completedAt !== null) {
    throw new RuleError('The parent task is complete. Undo that before starting this subtask.')
  }

  const ending = open.filter((entry) => {
    const other = findTask(tasks, entry.taskId)
    if (familyId(other) === familyId(task)) return true
    return !(isSimultaneous(tasks, task) && isSimultaneous(tasks, other))
  })
  return {
    end: endAll(ending, now, task.type === 'break' ? 'break' : 'switched'),
    start: [{ taskId, startedAt: now }]
  }
}

/** Pauses a task. Pausing a parent also pauses whichever of its subtasks is running. */
export function pauseTask(
  tasks: Task[],
  open: TimeEntry[],
  taskId: number,
  now: number
): Transition {
  const ending = open.filter(
    (e) => e.taskId === taskId || findTask(tasks, e.taskId).parentId === taskId
  )
  return { end: endAll(ending, now, 'paused'), start: [] }
}

export function pauseAll(open: TimeEntry[], now: number): Transition {
  return { end: endAll(open, now, 'paused'), start: [] }
}

/** The tasks that were running when work last stopped, without those that can't start again. */
export function lastActiveTasks(tasks: Task[], entries: TimeEntry[]): number[] {
  const canStart = (id: number): boolean => {
    const task = tasks.find((t) => t.id === id)
    if (task === undefined || task.type === 'break' || task.completedAt !== null) return false
    const parent = tasks.find((t) => t.id === task.parentId)
    return parent === undefined || parent.completedAt === null
  }
  const ended = entries.filter((e) => e.endedAt !== null && canStart(e.taskId))
  const lastEnd = Math.max(...ended.map((e) => e.endedAt!))
  return [...new Set(ended.filter((e) => e.endedAt === lastEnd).map((e) => e.taskId))]
}

export type Completion =
  | { status: 'needs-confirmation'; openSubtasks: Task[] }
  | { status: 'done'; transition: Transition; completedIds: number[] }

/** Completes a task. With open subtasks, nothing happens until the user confirms. */
export function completeTask(
  tasks: Task[],
  open: TimeEntry[],
  taskId: number,
  now: number,
  confirmed = false
): Completion {
  const task = findTask(tasks, taskId)
  if (task.type === 'break') throw new RuleError("Breaks can't be completed.")
  const openSubtasks = subtasksOf(tasks, taskId).filter((t) => t.completedAt === null)
  if (openSubtasks.length > 0 && !confirmed) return { status: 'needs-confirmation', openSubtasks }

  const completedIds = task.completedAt === null ? [taskId] : []
  completedIds.push(...openSubtasks.map((t) => t.id))
  const ending = open.filter((e) => completedIds.includes(e.taskId))
  return {
    status: 'done',
    transition: { end: endAll(ending, now, 'completed'), start: [] },
    completedIds
  }
}

/**
 * The tasks to reopen when a completion is undone: the task and the subtasks completed along with
 * it. Reopening a subtask also reopens its parent, which can't be complete with work left.
 */
export function undoCompletion(tasks: Task[], taskId: number): number[] {
  const task = findTask(tasks, taskId)
  if (task.completedAt === null) return []
  if (task.parentId !== null) {
    const parent = findTask(tasks, task.parentId)
    return parent.completedAt === null ? [taskId] : [taskId, parent.id]
  }
  const together = subtasksOf(tasks, taskId).filter((t) => t.completedAt === task.completedAt)
  return [taskId, ...together.map((t) => t.id)]
}

/** Open tasks in their own order, then completed ones, oldest completion first. */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completedAt === null && b.completedAt === null) {
      return a.position - b.position || a.id - b.id
    }
    if (a.completedAt === null) return -1
    if (b.completedAt === null) return 1
    return a.completedAt - b.completedAt || a.position - b.position
  })
}

/**
 * The tasks a break interrupted, if the break is still the latest thing that happened. Once another
 * task starts there is nothing left to offer. Consecutive breaks are followed back to the work
 * before the first one.
 */
export function resumableTasks(tasks: Task[], entries: TimeEntry[]): number[] {
  const isBreak = (e: TimeEntry): boolean => tasks.find((t) => t.id === e.taskId)?.type === 'break'
  const latest = entries.reduce<TimeEntry | null>(
    (a, b) => (a === null || b.startedAt > a.startedAt ? b : a),
    null
  )
  if (latest === null || !isBreak(latest)) return []
  if (entries.some((e) => e.endedAt === null && !isBreak(e))) return []

  const result = new Set<number>()
  const visited = new Set<number>()
  const queue = [latest]
  for (let current = queue.pop(); current; current = queue.pop()) {
    visited.add(current.id)
    for (const e of entries) {
      if (visited.has(e.id) || e.endReason !== 'break' || e.endedAt !== current.startedAt) continue
      if (isBreak(e)) queue.push(e)
      else result.add(e.taskId)
    }
  }
  return [...result].filter((id) => tasks.find((t) => t.id === id)?.completedAt === null)
}

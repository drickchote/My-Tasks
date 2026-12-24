import { describe, expect, it } from 'vitest'
import {
  completeTask,
  pauseAll,
  pauseTask,
  resumableTasks,
  sortTasks,
  startTask,
  undoCompletion
} from '../src/core/timer'
import { entry, task } from './helpers'

const NOW = 10_000
const started = (taskId: number) => [{ taskId, startedAt: NOW }]
const ended = (entryId: number, reason: string) => ({ entryId, endedAt: NOW, reason })

describe('rule 1: starting a task', () => {
  it('ends the running task when neither is simultaneous', () => {
    const tasks = [task(1), task(2)]
    expect(startTask(tasks, [entry(10, 1, 0)], 2, NOW)).toEqual({
      end: [ended(10, 'switched')],
      start: started(2)
    })
  })

  it.each([
    [true, false],
    [false, true]
  ])('ends the running task when only one is simultaneous (%s, %s)', (a, b) => {
    const tasks = [task(1, { simultaneous: a }), task(2, { simultaneous: b })]
    expect(startTask(tasks, [entry(10, 1, 0)], 2, NOW).end).toEqual([ended(10, 'switched')])
  })

  it('keeps the running task when both are simultaneous', () => {
    const tasks = [task(1, { simultaneous: true }), task(2, { simultaneous: true })]
    expect(startTask(tasks, [entry(10, 1, 0)], 2, NOW)).toEqual({ end: [], start: started(2) })
  })

  it('decides separately for each running task', () => {
    const tasks = [task(1, { simultaneous: true }), task(2), task(3, { simultaneous: true })]
    const open = [entry(10, 1, 0), entry(11, 2, 0)]
    expect(startTask(tasks, open, 3, NOW).end).toEqual([ended(11, 'switched')])
  })

  it('does nothing when the task is already running', () => {
    expect(startTask([task(1)], [entry(10, 1, 0)], 1, NOW)).toEqual({ end: [], start: [] })
  })

  it('refuses completed tasks and subtasks of completed tasks', () => {
    const tasks = [task(1, { completedAt: 1 }), task(2, { parentId: 1 })]
    expect(() => startTask(tasks, [], 1, NOW)).toThrow('complete')
    expect(() => startTask(tasks, [], 2, NOW)).toThrow('parent task is complete')
  })
})

describe('rule 2: subtasks', () => {
  const tasks = [
    task(1, { simultaneous: true }),
    task(2, { parentId: 1 }),
    task(3, { parentId: 1 }),
    task(4, { simultaneous: true }),
    task(5)
  ]

  it('ends the parent, even when it is simultaneous', () => {
    expect(startTask(tasks, [entry(10, 1, 0)], 2, NOW).end).toEqual([ended(10, 'switched')])
  })

  it('ends a sibling, even when the parent is simultaneous', () => {
    expect(startTask(tasks, [entry(10, 3, 0)], 2, NOW).end).toEqual([ended(10, 'switched')])
  })

  it('ends the running subtask when the parent starts', () => {
    expect(startTask(tasks, [entry(10, 2, 0)], 1, NOW).end).toEqual([ended(10, 'switched')])
  })

  it('inherits simultaneous from the parent', () => {
    expect(startTask(tasks, [entry(10, 4, 0)], 2, NOW).end).toEqual([])
    expect(startTask(tasks, [entry(10, 5, 0)], 2, NOW).end).toEqual([ended(10, 'switched')])
  })

  it("ignores the subtask's own simultaneous flag", () => {
    const own = [
      task(1),
      task(2, { parentId: 1, simultaneous: true }),
      task(4, { simultaneous: true })
    ]
    expect(startTask(own, [entry(10, 4, 0)], 2, NOW).end).toEqual([ended(10, 'switched')])
  })
})

describe('pausing', () => {
  const tasks = [task(1), task(2, { parentId: 1 }), task(3)]

  it('pauses the subtask that is running when the parent is paused', () => {
    const open = [entry(10, 2, 0), entry(11, 3, 0)]
    expect(pauseTask(tasks, open, 1, NOW).end).toEqual([ended(10, 'paused')])
  })

  it('pauses everything', () => {
    const open = [entry(10, 2, 0), entry(11, 3, 0)]
    expect(pauseAll(open, NOW).end).toHaveLength(2)
  })
})

describe('rule 3: timed breaks', () => {
  const tasks = [
    task(1, { simultaneous: true }),
    task(2, { simultaneous: true }),
    task(3),
    task(8, { type: 'break', simultaneous: true }),
    task(9, { type: 'break' })
  ]
  const interrupted = { endReason: 'break' } as const

  it('ends every session, including simultaneous ones', () => {
    const open = [entry(10, 1, 0), entry(11, 2, 0)]
    expect(startTask(tasks, open, 8, NOW).end).toEqual([ended(10, 'break'), ended(11, 'break')])
  })

  it('ends when work starts', () => {
    expect(startTask(tasks, [entry(10, 8, 0)], 1, NOW).end).toEqual([ended(10, 'switched')])
  })

  it('offers what was running, during the break and after it', () => {
    const before = [
      entry(9, 3, 0, 50),
      entry(10, 1, 0, 100, interrupted),
      entry(11, 2, 0, 100, interrupted)
    ]
    expect(resumableTasks(tasks, [...before, entry(12, 9, 100)])).toEqual([1, 2])
    expect(resumableTasks(tasks, [...before, entry(12, 9, 100, 200)])).toEqual([1, 2])
  })

  it('follows consecutive breaks back to the work', () => {
    const entries = [
      entry(10, 1, 0, 100, interrupted),
      entry(11, 9, 100, 200, interrupted),
      entry(12, 8, 200)
    ]
    expect(resumableTasks(tasks, entries)).toEqual([1])
  })

  it('offers nothing once other work has started', () => {
    const entries = [
      entry(10, 1, 0, 100, interrupted),
      entry(11, 9, 100, 200),
      entry(12, 3, 300, 400)
    ]
    expect(resumableTasks(tasks, entries)).toEqual([])
  })

  it('leaves out tasks completed in the meantime', () => {
    const done = tasks.map((t) => (t.id === 1 ? { ...t, completedAt: 150 } : t))
    const entries = [entry(10, 1, 0, 100, interrupted), entry(12, 9, 100, 200)]
    expect(resumableTasks(done, entries)).toEqual([])
  })
})

describe('rule 4: completing', () => {
  const tasks = [
    task(1),
    task(2, { parentId: 1 }),
    task(3, { parentId: 1, completedAt: 5 }),
    task(4)
  ]

  it('ends the session', () => {
    expect(completeTask(tasks, [entry(10, 4, 0)], 4, NOW)).toEqual({
      status: 'done',
      transition: { end: [ended(10, 'completed')], start: [] },
      completedIds: [4]
    })
  })

  it('asks for confirmation when there are open subtasks', () => {
    const result = completeTask(tasks, [], 1, NOW)
    expect(result).toEqual({ status: 'needs-confirmation', openSubtasks: [tasks[1]] })
  })

  it('completes the open subtasks once confirmed', () => {
    const result = completeTask(tasks, [entry(10, 2, 0)], 1, NOW, true)
    expect(result).toMatchObject({
      status: 'done',
      transition: { end: [ended(10, 'completed')] },
      completedIds: [1, 2]
    })
  })

  it('undo reopens only what was completed together', () => {
    const done = [
      task(1, { completedAt: NOW }),
      task(2, { parentId: 1, completedAt: NOW }),
      task(3, { parentId: 1, completedAt: 5 })
    ]
    expect(undoCompletion(done, 1)).toEqual([1, 2])
    expect(undoCompletion(done, 3)).toEqual([3, 1])
  })

  it('moves completed tasks to the end and undo restores the original place', () => {
    const list = [task(1, { completedAt: 5 }), task(2), task(3, { completedAt: 2 }), task(4)]
    expect(sortTasks(list).map((t) => t.id)).toEqual([2, 4, 3, 1])
    const undone = list.map((t) => (t.id === 1 ? { ...t, completedAt: null } : t))
    expect(sortTasks(undone).map((t) => t.id)).toEqual([1, 2, 4, 3])
  })
})
